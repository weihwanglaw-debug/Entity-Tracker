using static Database;
using static DirectoryData;
using System.Net.Mail;

public record ReminderStep(int DaysBefore, int RepeatDays);
public record MasterEdit(string Name, bool Active, string Description = "", Guid[]? Categories = null,
    string Heading = "", bool NeedsExpiry = false, int? MaximumAgeDays = null,
    string Kind = "", string Jurisdiction = "", string Contact = "", string Email = "",
    DateOnly? Appointed = null, DateOnly? ContractExpiry = null,
    ReminderStep[]? Steps = null, int? OverdueDays = null, int? EscalationDays = null);
public record MasterRow(Guid Id, long Version, MasterEdit Entry, int? DaysToExpiry = null);

public sealed partial class AdminStore
{
    // All identifiers are fixed server-side. Route values never become SQL.
    static string? MasterTable(string list) => list switch
    {
        "categories" => "categories",
        "obligation-types" => "obligation_types",
        "document-types" => "document_types",
        "reminder-types" => "reminder_types",
        "service-providers" => "service_providers",
        _ => null
    };

    async Task<List<MasterRow>> ReadMaster(string table, Guid? id = null)
    {
        var extra = table switch
        {
            "categories" => "coalesce(description,'')",
            "obligation_types" => "array_remove(ARRAY[category_id],NULL)",
            "document_types" => """
                heading,needs_expiry,maximum_age_days,
                ARRAY(SELECT category_id FROM document_type_categories WHERE document_id=m.id ORDER BY category_id)
                """,
            "reminder_types" => """
                description,overdue_days,escalation_days,
                ARRAY(SELECT days_before FROM reminder_steps WHERE reminder_id=m.id ORDER BY days_before DESC),
                ARRAY(SELECT repeat_days FROM reminder_steps WHERE reminder_id=m.id ORDER BY days_before DESC)
                """,
            "service_providers" => "kind,jurisdiction,contact,email,appointed,contract_expiry,contract_expiry-current_date",
            _ => throw new ArgumentException(nameof(table))
        };
        return await Rows(db, $"SELECT id,version,name,active,{extra} FROM {table} m WHERE @all OR id=@id ORDER BY name,id", r =>
        {
            int? Number(int i) => r.IsDBNull(i) ? null : r.GetInt32(i);
            DateOnly? Date(int i) => r.IsDBNull(i) ? null : r.GetFieldValue<DateOnly>(i);
            var entry = new MasterEdit(r.GetString(2), r.GetBoolean(3));
            entry = table switch
            {
                "categories" => entry with { Description = r.GetString(4) },
                "obligation_types" => entry with { Categories = r.GetFieldValue<Guid[]>(4) },
                "document_types" => entry with { Heading = r.GetString(4), NeedsExpiry = r.GetBoolean(5),
                    MaximumAgeDays = Number(6), Categories = r.GetFieldValue<Guid[]>(7) },
                "reminder_types" => entry with { Description = r.GetString(4), OverdueDays = Number(5), EscalationDays = Number(6),
                    Steps = r.GetFieldValue<int[]>(7).Zip(r.GetFieldValue<int[]>(8), (start,repeat) => new ReminderStep(start,repeat)).ToArray() },
                _ => entry with { Kind = r.GetString(4), Jurisdiction = r.GetString(5), Contact = r.GetString(6),
                    Email = r.GetString(7), Appointed = Date(8), ContractExpiry = Date(9) }
            };
            return new MasterRow(r.GetGuid(0),r.GetInt64(1),entry,table == "service_providers" ? Number(10) : null);
        }, ("all",id == null),("id",id ?? Guid.Empty));
    }

    public async Task<IResult> ListMaster(string list, ListQuery query, bool? active)
    {
        if (MasterTable(list) is not string table) return Results.NotFound();
        var rows = (await ReadMaster(table)).Where(row =>
        {
            var e = row.Entry;
            return (active == null || e.Active == active) && new[] { e.Name,e.Description,e.Heading,e.Kind,e.Jurisdiction,e.Contact,e.Email }.Any(query.Matches);
        });
        return Results.Ok(query.Slice(rows, r => query.SortBy switch
        {
            "status" => r.Entry.Active,
            "expiry" => r.Entry.ContractExpiry ?? DateOnly.MaxValue,
            "group" => r.Entry.Heading + "\t" + r.Entry.Name,
            _ => r.Entry.Name
        }));
    }

    public async Task<IResult> Reminder(Guid id) =>
        (await ReadMaster("reminder_types",id)).SingleOrDefault() is { } row ? Results.Ok(row) : Results.NotFound();

    public async Task<IResult> DeleteMaster(string list, Guid id)
    {
        if (MasterTable(list) is not string table) return Results.NotFound();
        var old = (await ReadMaster(table,id)).SingleOrDefault();
        if (old == null) return Results.NotFound();
        if (!Matches(old.Version)) return Stale();
        if (table == "categories" && await Scalar("""
            SELECT EXISTS(SELECT 1 FROM role_access_block_categories WHERE category_id=@id
                UNION ALL SELECT 1 FROM document_type_categories WHERE category_id=@id
                UNION ALL SELECT 1 FROM obligation_types WHERE category_id=@id)
            """, ("id",id)) is true)
            return Conflict("This category is used by a role or a master list. Deactivate it to keep existing references.");
        await Execute($"DELETE FROM {table} WHERE id=@id", ("id",id));
        await Audit(id,list + " deleted",old,null);
        return Results.Ok(new Saved(id));
    }

    public async Task<IResult> SaveMaster(string list, Guid? existing, MasterEdit input)
    {
        if (MasterTable(list) is not string table) return Results.NotFound();
        var id = existing ?? Guid.NewGuid();
        var old = existing == null ? null : (await ReadMaster(table,id)).SingleOrDefault();
        if (existing != null && old == null) return Results.NotFound();
        if (old != null && !Matches(old.Version)) return Stale();
        if (string.IsNullOrWhiteSpace(input.Name) || input.Name.Trim().Length > 200)
            return Invalid("name","Enter a name of up to 200 characters.");

        var fields = new Dictionary<string,object> { ["name"] = input.Name.Trim(), ["active"] = input.Active };
        var ids = input.Categories ?? [];
        if (table is "obligation_types" or "document_types")
        {
            if (table == "obligation_types" && ids.Length > 1) return Invalid("categories","Choose at most one category.");
            var allowed = (await Choices(db,true)).Where(c => c.Active || (old?.Entry.Categories ?? []).Contains(c.Id));
            if (ids.Distinct().Count() != ids.Length || ids.Except(allowed.Select(c => c.Id)).Any())
                return Invalid("categories","Choose active categories without duplicates.");
        }
        if (table is "categories" or "reminder_types") fields["description"] = input.Description?.Trim() ?? "";
        switch (table)
        {
            case "obligation_types":
                fields["category_id"] = ids.Length == 0 ? DBNull.Value : ids[0];
                break;
            case "document_types":
                if (string.IsNullOrWhiteSpace(input.Heading)) return Invalid("heading","Choose a group.");
                if (input.MaximumAgeDays is <= 0 || (input.NeedsExpiry && input.MaximumAgeDays.HasValue))
                    return Invalid("maximumAgeDays","Use a positive maximum age or an expiry date, never both.");
                fields["heading"] = input.Heading.Trim();
                fields["needs_expiry"] = input.NeedsExpiry;
                fields["maximum_age_days"] = (object?)input.MaximumAgeDays ?? DBNull.Value;
                break;
            case "reminder_types":
                if (input.Steps is not { Length: > 0 } steps || steps.Any(s => s == null || s.DaysBefore < 0 || s.RepeatDays < 1)
                    || !steps.Select(s => s.DaysBefore).SequenceEqual(steps.Select(s => s.DaysBefore).Distinct().OrderDescending()))
                    return Invalid("steps","Use at least one step. Start days must decrease to zero or above, with positive repeat intervals.");
                if (input.OverdueDays is null or <= 0) return Invalid("overdueDays","Enter a positive overdue repeat interval.");
                if (input.EscalationDays is <= 0) return Invalid("escalationDays","Enter a positive escalation interval or leave it blank.");
                fields["overdue_days"] = input.OverdueDays;
                fields["escalation_days"] = (object?)input.EscalationDays ?? DBNull.Value;
                break;
            case "service_providers":
                if (input.Kind is not ("Registered agent" or "Corporate secretary" or "Corporate secretary (outsourced)"))
                    return Invalid("kind","Select a provider type.");
                if (string.IsNullOrWhiteSpace(input.Jurisdiction)) return Invalid("jurisdiction","Enter a jurisdiction.");
                var email = input.Email?.Trim() ?? "";
                if (email != "" && (!MailAddress.TryCreate(email,out var address) || address.Address != email))
                    return Invalid("email","Enter a valid email address.");
                if (input.Appointed > input.ContractExpiry) return Invalid("contractExpiry","Expiry cannot precede appointment.");
                fields["kind"] = input.Kind;
                fields["jurisdiction"] = input.Jurisdiction.Trim();
                fields["contact"] = input.Contact?.Trim() ?? "";
                fields["email"] = email;
                fields["appointed"] = (object?)input.Appointed ?? DBNull.Value;
                fields["contract_expiry"] = (object?)input.ContractExpiry ?? DBNull.Value;
                break;
        }
        var columns = string.Join(",",fields.Keys);
        var parameters = string.Join(",",fields.Keys.Select(k => "@" + k));
        var assignments = string.Join(",",fields.Keys.Select(k => k + "=@" + k));
        var sql = old == null ? $"INSERT INTO {table}(id,{columns}) VALUES(@id,{parameters})"
            : $"UPDATE {table} SET {assignments},version=version+1,updated_at=now() WHERE id=@id";
        fields.Add("id",id);
        await Execute(sql, fields.Select(f => (f.Key,f.Value)).ToArray());
        if (table == "document_types")
        {
            await Execute("DELETE FROM document_type_categories WHERE document_id=@id", ("id",id));
            foreach (var category in ids)
                await Execute("INSERT INTO document_type_categories VALUES(@id,@category)", ("id",id), ("category",category));
        }
        if (table == "reminder_types")
        {
            await Execute("DELETE FROM reminder_steps WHERE reminder_id=@id", ("id",id));
            foreach (var step in input.Steps!)
                await Execute("INSERT INTO reminder_steps VALUES(@id,@start,@repeat)", ("id",id), ("start",step.DaysBefore), ("repeat",step.RepeatDays));
        }
        var saved = (await ReadMaster(table,id)).Single();
        await Audit(id,list + (old == null ? " created" : " updated"),old,saved);
        return Results.Ok(new Saved(id));
    }
}

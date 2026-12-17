using static DirectoryData;

public sealed partial class AdminStore
{
    public async Task<IResult> DeleteRole(Guid id)
    {
        var old = (await Roles(db,id)).SingleOrDefault();
        if (old == null) return Results.NotFound();
        if (old.BuiltIn) return Conflict("The System administrator role cannot be deleted.");
        if (!Matches(old.Version)) return Stale();
        if (old.Users.Length > 0) return Conflict("Remove all members before deleting this role.");
        await Execute("DELETE FROM roles WHERE id=@id",("id",id));
        await Audit(id,"Role deleted",old,null,true);
        return Results.Ok(new Saved(id));
    }

    public async Task<IResult> Duplicate(Guid id,CopyRole copy)
    {
        var role = (await Roles(db,id)).SingleOrDefault();
        if (role == null) return Results.NotFound();
        if (role.BuiltIn) return Conflict("The System administrator role cannot be duplicated.");
        if (!Matches(role.Version)) return Stale();
        return await SaveRole(null,new(copy.Name,role.Description,role.Blocks.Select(b => b with { Id=null }).ToArray()),role.Name);
    }

    public async Task<IResult> SaveRole(Guid? existing, RoleEdit input,string? copiedFrom=null)
    {
        var id = existing ?? Guid.NewGuid();
        var old = existing.HasValue ? (await Roles(db,id)).SingleOrDefault() : null;
        if (existing.HasValue && old == null) return Results.NotFound();
        if (old?.BuiltIn == true) return Conflict("The System administrator role cannot be edited.");
        if (old != null && !Matches(old.Version)) return Stale();
        if (string.IsNullOrWhiteSpace(input.Name)) return Invalid("name","Enter a role name.");
        if (input.Blocks is not { Length: >0 }) return Invalid("blocks","Add at least one access block.");
        var companies = (await Choices(db,false)).Select(c => c.Id).ToHashSet();
        var active = (await Choices(db,true)).Where(c => c.Active).Select(c => c.Id).ToHashSet();
        var seen = new HashSet<Guid>();
        for (int i=0;i<input.Blocks.Length;i++)
        {
            var b = input.Blocks[i];
            var key = $"blocks[{i}]";
            if (b == null || b.Companies == null || b.Categories == null) return Invalid(key,"Incomplete access block.");
            var previous = old?.Blocks.SingleOrDefault(x => x.Id == b.Id);
            if (b.Id is Guid block && (previous == null || !seen.Add(block))) return Invalid(key,"Invalid access block.");
            if (b.AllCompanies != (b.Companies.Length == 0) || b.Companies.Distinct().Count()!=b.Companies.Length || b.Companies.Any(c => !companies.Contains(c)))
                return Invalid(key,$"Block {i+1}: select companies or All companies.");
            if (b.AllCategories != (b.Categories.Length == 0) || b.Categories.Distinct().Count()!=b.Categories.Length)
                return Invalid(key,$"Block {i+1}: select categories or All categories.");
            foreach (var category in b.Categories.Where(c => !active.Contains(c)))
                if (previous == null || !previous.Categories.Contains(category) ||
                    (!previous.AllCompanies && (b.AllCompanies || b.Companies.Except(previous.Companies).Any())))
                    return Invalid(key,"Inactive categories cannot be added to new grants.");
        }

        var fields = new (string,object)[] { ("id",id),("name",input.Name.Trim()),("description",input.Description?.Trim() ?? "") };
        if (old == null)
            id = (Guid)(await Scalar("INSERT INTO roles(name,description) VALUES(@name,@description) RETURNING id",fields))!;
        else
        {
            await Execute("UPDATE roles SET name=@name,description=@description,version=version+1,updated_at=now() WHERE id=@id",fields);
            await Execute("DELETE FROM role_access_blocks WHERE role_id=@id",("id",id));
        }
        for (int i=0;i<input.Blocks.Length;i++)
        {
            var b=input.Blocks[i];
            var block=b.Id ?? Guid.NewGuid();
            await Execute("""
                INSERT INTO role_access_blocks(id,role_id,position,all_companies,all_categories,edit_profile)
                VALUES(@block,@role,@position,@allCompanies,@allCategories,@edit);
                INSERT INTO role_access_block_companies SELECT @block,unnest(@companies);
                INSERT INTO role_access_block_categories SELECT @block,unnest(@categories)
                """, ("block",block),("role",id),("position",i),("allCompanies",b.AllCompanies),("allCategories",b.AllCategories),
                ("edit",b.EditProfile),("companies",b.Companies),("categories",b.Categories));
        }
        var action = copiedFrom != null ? $"Duplicated from {copiedFrom}" : old == null ? "Role created" : "Role updated";
        await Audit(id,action,old,(await Roles(db,id)).Single(),true);
        return Results.Ok(new Saved(id));
    }
}

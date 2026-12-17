using Npgsql;
using static DirectoryData;

public record Grant(Guid RoleId, string Role, AccessBlock Block);
public record AccessScope(Grant[] Grants)
{
    // Never flatten company and category sets independently.
    IEnumerable<AccessBlock> For(Guid company) => Grants.Select(g => g.Block)
        .Where(b => b.AllCompanies || b.Companies.Contains(company));
    public bool CanViewCompany(Guid company) => For(company).Any();
    public bool CanEditProfile(Guid company) => For(company).Any(b => b.EditProfile);
    public bool CanAccessCategory(Guid company, Guid category) =>
        For(company).Any(b => b.AllCategories || b.Categories.Contains(category));
    public bool CanAccessItem(Guid company, IEnumerable<Guid> categories) =>
        categories.Any(category => CanAccessCategory(company, category));
    public IEnumerable<Choice> Manageable(Guid company, IEnumerable<Choice> choices) =>
        choices.Where(c => c.Active && CanAccessCategory(company, c.Id));
}

public static class AccessEngine
{
    public static async Task<AccessScope> Load(NpgsqlConnection db, Guid user)
    {
        var grants = await Rows(db, """
            SELECT r.id,r.name,b.id,coalesce(b.all_companies,true),
              ARRAY(SELECT company_id FROM role_access_block_companies WHERE block_id=b.id),
              coalesce(b.all_categories,true),ARRAY(SELECT category_id FROM role_access_block_categories WHERE block_id=b.id),
              coalesce(b.edit_profile,true)
            FROM users u JOIN user_roles m ON u.id=m.user_id JOIN roles r ON r.id=m.role_id
            LEFT JOIN role_access_blocks b ON b.role_id=r.id
            WHERE u.id=@user AND u.enabled AND NOT u.must_change_password
              AND (r.system_key='system_admin' OR b.id IS NOT NULL)
            ORDER BY r.name,b.position
            """, r => new Grant(r.GetGuid(0), r.GetString(1), new AccessBlock(r.IsDBNull(2) ? null : r.GetGuid(2),
                r.GetBoolean(3), r.GetFieldValue<Guid[]>(4), r.GetBoolean(5), r.GetFieldValue<Guid[]>(6), r.GetBoolean(7))), ("user", user));
        return new(grants.ToArray());
    }

    public static async Task<bool> EligibleRecipient(NpgsqlConnection db, Guid user, Guid role, Guid company, Guid[] categories)
    {
        var current = await Load(db, user);
        return current.Grants.Any(g => g.RoleId == role) && current.CanAccessItem(company, categories);
    }
}

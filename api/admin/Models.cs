public record Choice(Guid Id, string Name, bool Active);
public record AccessBlock(Guid? Id, bool AllCompanies, Guid[] Companies, bool AllCategories, Guid[] Categories, bool EditProfile);
public record RoleEdit(string Name, string Description, AccessBlock[] Blocks);
public record UserEdit(string Name, string Email, bool Enabled, Guid[] Roles, string? Password = null);
public record MembersEdit(Guid[] Users);
public record PasswordReset(string Password);
public record CopyRole(string Name);
public record Saved(Guid Id);
public record UserView(Guid Id, string Name, string Email, bool Enabled, Guid[] Roles, long Version)
{
    public string Status => !Enabled ? "Disabled" : Roles.Length == 0 ? "No role" : "Active";
}
public record RoleView(Guid Id, string Name, string Description, bool BuiltIn, Guid[] Users,
    long Version, DateTime UpdatedAt, AccessBlock[] Blocks)
{
    public string CompanyCount => BuiltIn || Blocks.Any(b => b.AllCompanies) ? "All" :
        Blocks.SelectMany(b => b.Companies).Distinct().Count().ToString();
}
public record HistoryEntry(DateTime OccurredAt, string Actor, string Action, string? Before, string? After);
public record PageResult<T>(T[] Items, int Total);
public record ListQuery(int? Page, int? PageSize, string? Search, string? SortBy, string? SortDirection)
{
    public bool Matches(string name) => name.Contains(Search?.Trim() ?? "", StringComparison.OrdinalIgnoreCase);
    public PageResult<T> Slice<T>(IEnumerable<T> source, Func<T,IComparable> key)
    {
        var size = Math.Clamp(PageSize ?? 25, 1, 200);
        var rows = source.ToArray();
        var sorted = SortDirection == "desc" ? rows.OrderByDescending(key) : rows.OrderBy(key);
        return new(sorted.Skip((Math.Clamp(Page ?? 1, 1, 10000000) - 1) * size).Take(size).ToArray(), rows.Length);
    }
}

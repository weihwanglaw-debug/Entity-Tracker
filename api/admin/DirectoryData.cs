using Npgsql;
using static Database;

public static class DirectoryData
{
    public static async Task<List<T>> Rows<T>(NpgsqlConnection db, string query, Func<NpgsqlDataReader,T> map,
        params (string,object)[] values)
    {
        await using var cmd = Sql(db, query, values);
        await using var reader = await cmd.ExecuteReaderAsync();
        var rows = new List<T>();
        while (await reader.ReadAsync()) rows.Add(map(reader));
        return rows;
    }

    public static Task<List<Choice>> Choices(NpgsqlConnection db, bool categories) =>
        Rows(db, categories ? "SELECT id,name,active FROM categories ORDER BY name" : "SELECT id,name,true FROM companies ORDER BY name",
            r => new Choice(r.GetGuid(0), r.GetString(1), r.GetBoolean(2)));

    public static Task<List<UserView>> Users(NpgsqlConnection db, Guid? id = null) =>
        Rows(db, """
            SELECT id,name,email,enabled,ARRAY(SELECT role_id FROM user_roles WHERE user_id=u.id ORDER BY role_id),version
            FROM users u WHERE @all OR id=@id ORDER BY name,id
            """, r => new UserView(r.GetGuid(0),r.GetString(1),r.GetString(2),r.GetBoolean(3),r.GetFieldValue<Guid[]>(4),r.GetInt64(5)),
            ("all", id == null), ("id", id ?? Guid.Empty));

    public static async Task<List<RoleView>> Roles(NpgsqlConnection db, Guid? id = null)
    {
        var blocks = await Rows(db, """
            SELECT role_id,id,all_companies,ARRAY(SELECT company_id FROM role_access_block_companies WHERE block_id=b.id ORDER BY company_id),
                   all_categories,ARRAY(SELECT category_id FROM role_access_block_categories WHERE block_id=b.id ORDER BY category_id),edit_profile
            FROM role_access_blocks b WHERE @all OR role_id=@id ORDER BY position
            """, r => (Role: r.GetGuid(0), Block: new AccessBlock(r.GetGuid(1),r.GetBoolean(2),r.GetFieldValue<Guid[]>(3),
                r.GetBoolean(4),r.GetFieldValue<Guid[]>(5),r.GetBoolean(6))), ("all",id == null), ("id", id ?? Guid.Empty));
        var lookup = blocks.ToLookup(x => x.Role, x => x.Block);
        return await Rows(db, """
            SELECT id,name,coalesce(description,''),system_key IS NOT NULL,
                ARRAY(SELECT user_id FROM user_roles WHERE role_id=r.id ORDER BY user_id),version,updated_at
            FROM roles r WHERE @all OR id=@id ORDER BY name,id
            """, r => new RoleView(r.GetGuid(0),r.GetString(1),r.GetString(2),r.GetBoolean(3),r.GetFieldValue<Guid[]>(4),
                r.GetInt64(5),r.GetDateTime(6),lookup[r.GetGuid(0)].ToArray()), ("all",id == null), ("id", id ?? Guid.Empty));
    }
}

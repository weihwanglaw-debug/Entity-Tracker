using Npgsql;
using System.Text.Json;
using static Database;
using static DirectoryData;

public sealed partial class AdminStore(NpgsqlDataSource source, ICredentials credentials, Security security)
{
    NpgsqlConnection db = null!;
    Guid actor;
    string? match;
    static IResult Invalid(string field,string message) => Results.ValidationProblem(new Dictionary<string,string[]> { [field]=[message] });
    static IResult Conflict(string message) => Results.Problem(statusCode:409,title:message);
    static IResult Stale() => Results.Problem(statusCode:412,title:"This record changed. Reload before saving.");
    bool Matches(long version) => match == version.ToString();
    Task<int> Execute(string text, params (string,object)[] args) => Sql(db,text,args).ExecuteNonQueryAsync();
    Task<object?> Scalar(string text, params (string,object)[] args) => Sql(db,text,args).ExecuteScalarAsync();

    const string ActiveAdmin = """
        SELECT EXISTS (SELECT 1 FROM users u JOIN user_roles m ON m.user_id=u.id JOIN roles r ON m.role_id=r.id
          WHERE r.system_key='system_admin' AND u.enabled AND NOT u.must_change_password AND (@any OR u.id=@actor))
        """;

    public async ValueTask<object?> Run(EndpointFilterInvocationContext invocation, EndpointFilterDelegate next)
    {
        var http = invocation.HttpContext;
        actor = SessionAccess.UserId(http.User);
        match = http.Request.Headers.IfMatch.ToString().Trim('"');
        var write = !HttpMethods.IsGet(http.Request.Method);
        await using var conn = await source.OpenConnectionAsync();
        db = conn;
        await using var tx = await db.BeginTransactionAsync(write ? System.Data.IsolationLevel.ReadCommitted : System.Data.IsolationLevel.RepeatableRead);
        try
        {
            // Serialise administrator changes, then recheck the caller after waiting.
            if (write) await Execute("SELECT pg_advisory_xact_lock(7470281)");
            if (await Scalar(ActiveAdmin, ("any",false),("actor",actor)) is not true) return Results.Forbid();
            var result = await next(invocation);
            if (result is IStatusCodeHttpResult { StatusCode: >= 400 }) return result;
            if (write && await Scalar(ActiveAdmin, ("any",true),("actor",actor)) is not true)
                return Conflict("Keep at least one active System administrator who can sign in.");
            await tx.CommitAsync();
            return result;
        }
        catch (PostgresException ex) when (ex.SqlState == PostgresErrorCodes.UniqueViolation)
        {
            return Conflict("That email or role name is already in use.");
        }
        catch (PostgresException ex) when (ex.SqlState == PostgresErrorCodes.ForeignKeyViolation)
        {
            return Conflict("A referenced record is missing or still in use. Refresh and try again.");
        }
    }

    async Task Audit(Guid id, string action, object? before, object? after, bool role = false)
    {
        const string values = " VALUES(@actor,@action,@id,cast(@old AS jsonb),cast(@new AS jsonb))";
        await Execute("INSERT INTO admin_activity_log(actor_id,action,record_id,old_values,new_values)" + values +
            (role ? ";INSERT INTO role_history(actor_id,action,role_id,old_values,new_values)" + values : ""),
            ("actor",actor), ("action",action), ("id",id), ("old",JsonSerializer.Serialize(before)), ("new",JsonSerializer.Serialize(after)));
    }

    public async Task<IResult> ListUsers(ListQuery q, Guid? role, string? status)
    {
        var rows = (await Users(db)).Where(u => (role == null || u.Roles.Contains(role.Value)) &&
            (string.IsNullOrEmpty(status) || u.Status == status) && (q.Matches(u.Name) || q.Matches(u.Email)));
        return Results.Ok(q.Slice(rows,u => q.SortBy switch { "email" => u.Email, "status" => u.Status, _ => u.Name }));
    }

    public async Task<IResult> ListRoles(ListQuery q)
    {
        var rows = (await Roles(db)).Where(r => q.Matches(r.Name));
        return Results.Ok(q.Slice(rows,r => q.SortBy switch { "updatedAt" => r.UpdatedAt, "users" => r.Users.Length, _ => (r.BuiltIn ? "0" : "1") + r.Name }));
    }

    public async Task<IResult> Lookup(ListQuery q,bool categories,bool? active = null) =>
        Results.Ok(q.Slice((await Choices(db,categories)).Where(c => q.Matches(c.Name) && (active == null || c.Active == active)),c => c.Name));

    public async Task<IResult> User(Guid id) =>
        (await Users(db,id)).SingleOrDefault() is {} user ? Results.Ok(user) : Results.NotFound();
    public async Task<IResult> Role(Guid id) =>
        (await Roles(db,id)).SingleOrDefault() is {} role ? Results.Ok(role) : Results.NotFound();
    public async Task<IResult> Effective(Guid id) =>
        (await Users(db,id)).Count == 0 ? Results.NotFound() : Results.Ok(await AccessEngine.Load(db,id));
    public async Task<IResult> Members(Guid id,ListQuery q) =>
        (await Roles(db,id)).Count == 0 ? Results.NotFound() : await ListUsers(q,id,null);
    public async Task<IResult> History(Guid id,ListQuery q)
    {
        if ((await Roles(db,id)).Count == 0) return Results.NotFound();
        var rows = await Rows(db, """
            SELECT h.occurred_at,u.name,h.action,h.old_values::text,h.new_values::text
            FROM role_history h JOIN users u ON u.id=h.actor_id WHERE h.role_id=@id ORDER BY h.id DESC
            """, r => new HistoryEntry(r.GetDateTime(0),r.GetString(1),r.GetString(2),r.GetString(3),r.GetString(4)),("id",id));
        return Results.Ok(q.Slice(rows.Where(h => q.Matches(h.Actor) || q.Matches(h.Action)),
            h => q.SortBy == "actor" ? h.Actor : -h.OccurredAt.Ticks));
    }

    async Task Membership(Guid user, Guid role, bool add)
    {
        if (add) await Execute("INSERT INTO user_roles(user_id,role_id,assigned_by) VALUES(@user,@role,@actor)",
            ("user",user),("role",role),("actor",actor));
        else await Execute("DELETE FROM user_roles WHERE user_id=@user AND role_id=@role",("user",user),("role",role));
        var person = new { Id=user, Name=await Scalar("SELECT name FROM users WHERE id=@user",("user",user)) };
        await Audit(role,add ? "Member added" : "Member removed",add ? null : person,add ? person : null,true);
    }
    Task<int> TouchRole(Guid id) => Execute("UPDATE roles SET version=version+1,updated_at=now() WHERE id=@id",("id",id));

    public async Task<IResult> SaveMembers(Guid id, MembersEdit input)
    {
        var role = (await Roles(db,id)).SingleOrDefault();
        if (role == null) return Results.NotFound();
        if (!Matches(role.Version)) return Stale();
        if (input.Users == null || input.Users.Distinct().Count() != input.Users.Length) return Invalid("users","Select each user once.");
        foreach (var user in role.Users.Union(input.Users).Where(u => role.Users.Contains(u) != input.Users.Contains(u)))
        {
            await Membership(user,id,input.Users.Contains(user));
            await Execute("UPDATE users SET version=version+1,updated_at=now() WHERE id=@id",("id",user));
        }
        await TouchRole(id);
        return Results.Ok(new Saved(id));
    }

    public async Task<IResult> SaveUser(Guid? existing, UserEdit input)
    {
        if (string.IsNullOrWhiteSpace(input.Name)) return Invalid("name","Enter a name.");
        var email = input.Email?.Trim();
        if (email == null || email.Length > 254 || !System.Net.Mail.MailAddress.TryCreate(email,out var address) || address.Address != email)
            return Invalid("email","Enter a valid email.");
        if (input.Roles == null || input.Roles.Distinct().Count() != input.Roles.Length) return Invalid("roles","Select each role once.");
        var id = existing ?? Guid.NewGuid();
        UserView? old = null;
        if (existing == null)
        {
            if (string.IsNullOrEmpty(input.Password) || !credentials.ValidPassword(input.Password)) return PasswordError();
            await Execute("""
                INSERT INTO users(id,name,email,enabled,password_hash) VALUES(@id,@name,@email,@enabled,@hash)
                """,("id",id),("name",input.Name.Trim()),("email",email),("enabled",input.Enabled),("hash",credentials.Hash(input.Password)));
        }
        else
        {
            if (input.Password != null) return Invalid("password","Use Reset password to change a password.");
            await Execute("SELECT id FROM users WHERE id=@id FOR UPDATE",("id",id));
            old = (await Users(db,id)).SingleOrDefault();
            if (old == null) return Results.NotFound();
            if (!Matches(old.Version)) return Stale();
            await Execute("""
                UPDATE users SET name=@name,email=@email,enabled=@enabled,version=version+1,updated_at=now(),
                    security_version=security_version+CASE WHEN enabled AND NOT @enabled THEN 1 ELSE 0 END WHERE id=@id
                """,("id",id),("name",input.Name.Trim()),("email",email),("enabled",input.Enabled));
        }
        var previous = old?.Roles ?? [];
        foreach (var role in previous.Union(input.Roles).Where(r => previous.Contains(r) != input.Roles.Contains(r)))
        {
            await Membership(id,role,input.Roles.Contains(role));
            await TouchRole(role);
        }
        await Audit(id,old == null ? "User created" : "User updated",old,(await Users(db,id)).Single());
        return Results.Ok(new Saved(id));
    }

    IResult PasswordError() => Invalid("password",$"Enter a password of {security.MinimumLength}–{security.MaximumLength} characters.");
    public async Task<IResult> Reset(Guid id,PasswordReset input)
    {
        if (id == actor) return Conflict("Change your own password from My account.");
        if (string.IsNullOrEmpty(input.Password) || !credentials.ValidPassword(input.Password)) return PasswordError();
        if (!long.TryParse(match,out var version)) return Stale();
        var changed = await Execute("""
            UPDATE users SET password_hash=@hash,security_version=security_version+1,must_change_password=false,
                version=version+1,updated_at=now() WHERE id=@id AND version=@version
            """, ("id",id),("hash",credentials.Hash(input.Password)),("version",version));
        if (changed == 0) return Stale();
        await Audit(id,"Password reset",null,null);
        return Results.Ok(new Saved(id));
    }
}

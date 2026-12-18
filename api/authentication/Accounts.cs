using System.Security.Claims;
using System.Security.Cryptography;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Npgsql;
using static Database;

public record LoginInput(string Email, string Password);
public record PasswordInput(string CurrentPassword, string NewPassword);
public record Account(string Name, string Email, bool MustChangePassword, string[] Menu, bool HasRoles);
public record Config(string ProductName, int MinimumLength, int MaximumLength, string CompanyName, bool HasLogo, long Version);
public record Csrf(string Token);

public sealed class Accounts(NpgsqlDataSource db, ICredentials credentials, Security settings)
{
    readonly string dummy = credentials.Hash(Convert.ToHexString(RandomNumberGenerator.GetBytes(32)));
    public static Account Current(ClaimsPrincipal user) => new(user.Identity!.Name!, user.FindFirstValue(ClaimTypes.Email)!,
        user.HasClaim("change", "required"), SessionAccess.Admin(user) ?
        ["Dashboard", "Companies", "People", "Compliance", "Alerts", "Documents", "Reports", "Master lists", "Master setup", "Users and roles"] : user.HasClaim("assigned","yes") ? ["Companies", "Compliance", "Alerts", "Documents"] : [], user.HasClaim("assigned","yes"));

    public async Task<IResult> Login(LoginInput input, HttpContext context)
    {
        if (string.IsNullOrWhiteSpace(input.Email) || input.Email.Length > 254 || string.IsNullOrEmpty(input.Password) || input.Password.Length > settings.MaximumLength)
            return Results.ValidationProblem(new Dictionary<string, string[]> { ["credentials"] = ["Enter a valid email and password."] });
        var email = input.Email.Trim().ToLowerInvariant();
        var key = Hash(email);
        await using var connection = await db.OpenConnectionAsync();
        await using var tx = await connection.BeginTransactionAsync();
        await Sql(connection, "SELECT pg_advisory_xact_lock(hashtextextended(@key,0))", ("key", key)).ExecuteNonQueryAsync();
        if (await Sql(connection, "SELECT locked_until>now() FROM login_attempts WHERE identifier_hash=@key", ("key", key)).ExecuteScalarAsync() is true)
            return Results.Problem(statusCode: 429, title: "Too many attempts. Try again later.");
        Guid id = default;
        var hash = dummy;
        long version = 0;
        await using (var row = await Sql(connection, "SELECT id,password_hash,security_version FROM users WHERE normalized_email=@email AND enabled FOR UPDATE", ("email", email)).ExecuteReaderAsync())
        {
            if (await row.ReadAsync()) { id = row.GetGuid(0); hash = row.GetString(1); version = row.GetInt64(2); }
        }
        if (!credentials.Verify(hash, input.Password) || id == default)
        {
            await Sql(connection, """
                INSERT INTO login_attempts AS a(identifier_hash,failures,started_at) VALUES(@key,1,now())
                ON CONFLICT(identifier_hash) DO UPDATE SET
                  failures=CASE WHEN a.started_at<=now()-@span THEN 1 ELSE a.failures+1 END,
                  started_at=CASE WHEN a.started_at<=now()-@span THEN now() ELSE a.started_at END,
                  locked_until=CASE WHEN a.started_at>now()-@span AND a.failures+1>=@limit THEN now()+@span END
                """, ("key", key), ("span", TimeSpan.FromMinutes(settings.LockMinutes)), ("limit", settings.Attempts)).ExecuteNonQueryAsync();
            await tx.CommitAsync();
            return Results.Problem(statusCode: 401, title: "Invalid email or password.");
        }
        var token = Convert.ToHexString(RandomNumberGenerator.GetBytes(32));
        var expires = DateTimeOffset.UtcNow.AddHours(settings.SessionHours);
        await Sql(connection, """
            DELETE FROM login_attempts WHERE identifier_hash=@key;
            INSERT INTO auth_sessions(token_hash,user_id,security_version,expires_at) VALUES(@hash,@id,@version,@expires);
            INSERT INTO admin_activity_log(actor_id,action,record_id) VALUES(@id,'session.started',@id)
            """, ("key", key), ("hash", Hash(token)), ("id", id), ("version", version), ("expires", expires)).ExecuteNonQueryAsync();
        await tx.CommitAsync();
        var identity = new ClaimsIdentity([new Claim(ClaimTypes.NameIdentifier, id.ToString()), new Claim("session", token)], CookieAuthenticationDefaults.AuthenticationScheme);
        await context.SignInAsync(new ClaimsPrincipal(identity), new AuthenticationProperties { ExpiresUtc = expires, AllowRefresh = false });
        return Results.NoContent();
    }

    public async Task<IResult> Logout(HttpContext context)
    {
        await using var connection = await db.OpenConnectionAsync();
        await Sql(connection, """
            UPDATE auth_sessions SET revoked_at=now() WHERE token_hash=@hash;
            INSERT INTO admin_activity_log(actor_id,action,record_id) VALUES(@id,'session.ended',@id)
            """, ("hash", Hash(context.User.FindFirstValue("session")!)), ("id", SessionAccess.UserId(context.User))).ExecuteNonQueryAsync();
        await context.SignOutAsync();
        return Results.NoContent();
    }

    public async Task<IResult> Change(PasswordInput input, HttpContext context)
    {
        if (string.IsNullOrEmpty(input.NewPassword) || !credentials.ValidPassword(input.NewPassword) || input.NewPassword == input.CurrentPassword)
            return Results.ValidationProblem(new Dictionary<string, string[]> { ["newPassword"] = [$"Use a different password of {settings.MinimumLength}–{settings.MaximumLength} characters."] });
        var id = SessionAccess.UserId(context.User);
        await using var connection = await db.OpenConnectionAsync();
        await using var tx = await connection.BeginTransactionAsync();
        var hash = await Sql(connection, "SELECT password_hash FROM users WHERE id=@id AND enabled FOR UPDATE", ("id", id)).ExecuteScalarAsync();
        if (hash is not string stored || string.IsNullOrEmpty(input.CurrentPassword) || input.CurrentPassword.Length > settings.MaximumLength || !credentials.Verify(stored, input.CurrentPassword))
            return Results.ValidationProblem(new Dictionary<string, string[]> { ["currentPassword"] = ["Check your current password."] });
        await Sql(connection, """
            UPDATE users SET password_hash=@hash, must_change_password=false, security_version=security_version+1,
                version=version+1,updated_at=now() WHERE id=@id;
            UPDATE auth_sessions SET revoked_at=now() WHERE user_id=@id AND revoked_at IS NULL;
            INSERT INTO admin_activity_log(actor_id,action,record_id) VALUES(@id,'password.changed',@id)
            """, ("hash", credentials.Hash(input.NewPassword)), ("id", id)).ExecuteNonQueryAsync();
        await tx.CommitAsync();
        await context.SignOutAsync();
        return Results.NoContent();
    }
}

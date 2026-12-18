using Microsoft.AspNetCore.Authentication.Cookies;
using System.Security.Claims;
using Npgsql;
using static Database;

public static class SessionAccess
{
    public static async Task Validate(CookieValidatePrincipalContext context)
    {
        var services = context.HttpContext.RequestServices;
        var settings = services.GetRequiredService<Security>();
        await using var connection = await services.GetRequiredService<NpgsqlDataSource>().OpenConnectionAsync();
        await using var reader = await Sql(connection, """
            UPDATE auth_sessions s SET last_seen=now() FROM users u
            WHERE s.user_id=u.id AND u.enabled AND s.security_version=u.security_version
              AND s.token_hash=@hash AND s.revoked_at IS NULL AND s.expires_at>now()
              AND s.last_seen>now()-@idle
            RETURNING u.id,u.name,u.email,u.must_change_password,
              EXISTS (SELECT 1 FROM user_roles ur JOIN roles r ON r.id=ur.role_id
                      WHERE ur.user_id=u.id AND r.system_key='system_admin'),
              EXISTS (SELECT 1 FROM user_roles ur WHERE ur.user_id=u.id)
            """, ("hash", Hash(context.Principal!.FindFirstValue("session")!)),
            ("idle", TimeSpan.FromMinutes(settings.IdleMinutes))).ExecuteReaderAsync();
        if (!await reader.ReadAsync()) { context.RejectPrincipal(); return; }
        var identity = (ClaimsIdentity)context.Principal!.Identity!;
        identity.AddClaim(new(ClaimTypes.Name, reader.GetString(1)));
        identity.AddClaim(new(ClaimTypes.Email, reader.GetString(2)));
        if (reader.GetBoolean(5)) identity.AddClaim(new("assigned","yes"));
        if (reader.GetBoolean(3)) identity.AddClaim(new("change", "required"));
        else if (reader.GetBoolean(4)) identity.AddClaim(new(ClaimTypes.Role, "system_admin"));
    }

    public static Guid UserId(ClaimsPrincipal user) => Guid.Parse(user.FindFirstValue(ClaimTypes.NameIdentifier)!);
    public static bool Admin(ClaimsPrincipal user) => user.IsInRole("system_admin");
}

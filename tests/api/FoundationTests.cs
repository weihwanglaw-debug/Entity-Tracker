using System.Net;
using System.Net.Http.Json;
using System.Security.Cryptography;
using Microsoft.AspNetCore.Mvc.Testing;
using Npgsql;
using Xunit;
using static Database;

[Collection("Foundation")]
public class FoundationTests
{
    static string RandomSecret() => Convert.ToHexString(RandomNumberGenerator.GetBytes(24));

    [Fact]
    public async Task FoundationWorkflow()
    {
        var cancellation = TestContext.Current.CancellationToken;
        var cs = Environment.GetEnvironmentVariable("ENTITYHUB_TEST_OWNER")!;
        Assert.Equal("entityhub_test", new NpgsqlConnectionStringBuilder(cs).Database);
        Assert.Equal("entityhub_test", new NpgsqlConnectionStringBuilder(Environment.GetEnvironmentVariable("ConnectionStrings__EntityHub")).Database);
        await using var db = NpgsqlDataSource.Create(cs);
        await Migrate(db);
        await Migrate(db);
        await using var factory = new WebApplicationFactory<Program>();
        var client = factory.CreateClient(new() { BaseAddress = new Uri("https://localhost"), AllowAutoRedirect = false });
        var credentials = (ICredentials)factory.Services.GetService(typeof(ICredentials))!;
        var policy = await client.GetFromJsonAsync<Config>("/api/v1/app-config", cancellation);
        Assert.Equal(6, policy!.MinimumLength);
        Assert.Equal(128, policy.MaximumLength);
        Assert.True(credentials.ValidPassword(new string('a', 128)));
        Assert.False(credentials.ValidPassword(new string('a', 129)));
        await Assert.ThrowsAsync<ArgumentException>(() => Seed(db, "initial@example.test", RandomSecret()[..5], credentials));
        await Seed(db, "initial@example.test", RandomSecret()[..6], credentials);
        await using var conn = await db.OpenConnectionAsync(cancellation);
        async Task<long> CountUsers() => (long)(await Sql(conn, "SELECT count(*) FROM users").ExecuteScalarAsync(cancellation))!;
        var before = await CountUsers();
        await Seed(db, "other@example.test", RandomSecret(), credentials);
        Assert.Equal(before, await CountUsers());
        var email = $"{Guid.NewGuid():N}@example.test";
        var password = RandomSecret();
        var id = (Guid)(await Sql(conn, "INSERT INTO users(name,email,password_hash) VALUES('Fixture',@email,@hash) RETURNING id",
            ("email", email), ("hash", credentials.Hash(password))).ExecuteScalarAsync(cancellation))!;
        async Task<HttpResponseMessage> Post(string route, object value)
        {
            var token = await client.GetFromJsonAsync<Csrf>("/api/v1/auth/csrf", cancellation);
            var req = new HttpRequestMessage(HttpMethod.Post, "/api/v1/auth/" + route) { Content = JsonContent.Create(value) };
            req.Headers.Add("X-CSRF", token!.Token);
            return await client.SendAsync(req, cancellation);
        }
        const string me = "/api/v1/auth/me";
        var login = new LoginInput(email, password);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync(me, cancellation)).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync("/api/v1/auth/login", login, cancellation)).StatusCode);
        var signed = await Post("login", login);
        Assert.Equal(HttpStatusCode.NoContent, signed.StatusCode);
        var cookie = signed.Headers.GetValues("Set-Cookie").First().ToLowerInvariant();
        Assert.Contains("secure", cookie);
        Assert.Contains("httponly", cookie);
        Assert.Empty((await client.GetFromJsonAsync<Account>(me, cancellation))!.Menu);
        await Sql(conn, "INSERT INTO user_roles(user_id,role_id) SELECT @id,id FROM roles WHERE system_key='system_admin'", ("id", id)).ExecuteNonQueryAsync(cancellation);
        Assert.Contains("Users and roles", (await client.GetFromJsonAsync<Account>(me, cancellation))!.Menu);
        await Sql(conn, "UPDATE users SET enabled=false WHERE id=@id", ("id", id)).ExecuteNonQueryAsync(cancellation);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync(me, cancellation)).StatusCode);
        await Sql(conn, "UPDATE users SET enabled=true,security_version=security_version+1 WHERE id=@id", ("id", id)).ExecuteNonQueryAsync(cancellation);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync(me, cancellation)).StatusCode);
        await Post("login", login);
        await Sql(conn, "UPDATE auth_sessions SET last_seen=now()-interval '1 hour' WHERE user_id=@id", ("id", id)).ExecuteNonQueryAsync(cancellation);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync(me, cancellation)).StatusCode);
        await Post("login", login);
        var changed = RandomNumberGenerator.GetString("abcdefghijklmnopqrstuvwxyz", 6);
        Assert.Equal(HttpStatusCode.BadRequest, (await Post("change-password", new PasswordInput(password,"short"))).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await Post("change-password", new PasswordInput(password,changed))).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync(me, cancellation)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await Post("login", login)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await Post("login", new LoginInput(email, changed))).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await Post("logout", new { })).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync(me, cancellation)).StatusCode);
        for (var i = 0; i < 5; i++) Assert.Equal(HttpStatusCode.Unauthorized, (await Post("login", login)).StatusCode);
        Assert.Equal(HttpStatusCode.TooManyRequests, (await Post("login", new LoginInput(email, changed))).StatusCode);
        await Sql(conn, "UPDATE users SET enabled=false WHERE id=@id", ("id", id)).ExecuteNonQueryAsync(cancellation);
    }
}

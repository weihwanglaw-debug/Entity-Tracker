using Microsoft.Extensions.DependencyInjection;
using Microsoft.AspNetCore.Hosting;
using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Npgsql;
using Xunit;
using static Database;

[Collection("Foundation")]
public partial class AdminTests
{
    sealed class CaptureMail : IEmailService
    {
        public bool Fail;
        public int Count;
        public string Body = "";
        public string To = "";
        public Task Send(DeliverySettings settings, string recipient, string subject, string body)
        {
            if (Fail) throw new System.Net.Mail.SmtpException("Local test refusal");
            Count++;
            Body = body;
            To = recipient;
            return Task.CompletedTask;
        }
    }

    static CancellationToken Token => TestContext.Current.CancellationToken;
    static async Task<HttpResponseMessage> Send(HttpClient client, string method, string route, object? body = null, long? version = null)
    {
        var csrf = await client.GetFromJsonAsync<Csrf>("/api/v1/auth/csrf", Token);
        using var request = new HttpRequestMessage(new HttpMethod(method), "/api/v1/" + route);
        if (body != null) request.Content = JsonContent.Create(body);
        request.Headers.Add("X-CSRF", csrf!.Token);
        if (version.HasValue) request.Headers.Add("If-Match", $"\"{version}\"");
        return await client.SendAsync(request, Token);
    }
    static async Task<Guid> SavedId(HttpResponseMessage response)
    {
        Assert.True(response.IsSuccessStatusCode, await response.Content.ReadAsStringAsync(Token));
        return (await response.Content.ReadFromJsonAsync<Saved>(Token))!.Id;
    }
    static async Task<T> Get<T>(HttpClient client, string route) =>
        (await client.GetFromJsonAsync<T>("/api/v1/" + route, Token))!;

    [Fact]
    public async Task AdminSafeguardsAndImmediateRevocation()
    {
        var owner = Environment.GetEnvironmentVariable("ENTITYHUB_TEST_OWNER")!;
        Assert.Equal("entityhub_test", new NpgsqlConnectionStringBuilder(owner).Database);
        Assert.Equal("entityhub_test", new NpgsqlConnectionStringBuilder(Environment.GetEnvironmentVariable("ConnectionStrings__EntityHub")).Database);
        await using var db = new NpgsqlConnection(owner);
        await db.OpenAsync(Token);
        var inbox = new CaptureMail();
        await using var factory = new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
            builder.ConfigureServices(services => services.AddSingleton<IEmailService>(inbox)));
        HttpClient Client() => factory.CreateClient(new() { BaseAddress = new Uri("https://localhost"), AllowAutoRedirect = false });
        using var admin = Client();
        using var staff = Client();
        const string email = "browser@example.test";
        Assert.Equal(HttpStatusCode.NoContent, (await Send(admin, "POST", "auth/login",
            new LoginInput(email, Environment.GetEnvironmentVariable("ENTITYHUB_BROWSER_PASSWORD")!))).StatusCode);
        var brand = await Get<Branding>(admin, "system-settings");
        var update = new BrandingEdit(brand.ProductName, brand.CompanyName, null, false);
        Assert.Equal(HttpStatusCode.Unauthorized, (await staff.GetAsync("/api/v1/auth/me/access", Token)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await staff.GetAsync("/api/v1/system-settings", Token)).StatusCode);
        Assert.Equal(HttpStatusCode.PreconditionFailed, (await Send(admin, "PUT", "system-settings", update, brand.Version - 1)).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await Send(admin, "PUT", "system-settings", update with { ProductName = " " }, brand.Version)).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await Send(admin, "PUT", "system-settings", update with { Logo = "PHN2Zy8+" }, brand.Version)).StatusCode);
        Assert.Equal(brand.ProductName, (await Get<Config>(staff, "app-config")).ProductName);
        var adminUser = (await Get<PageResult<UserView>>(admin, "users?search=" + email)).Items.Single();
        var builtin = await Get<RoleView>(admin, "roles/" + adminUser.Roles.Single());
        var root = "roles/" + builtin.Id;
        Assert.True(builtin.BuiltIn);
        Assert.Equal(HttpStatusCode.Conflict, (await Send(admin, "DELETE", root, null, builtin.Version)).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, (await Send(admin, "POST", root + "/duplicate", new CopyRole("Copy"), builtin.Version)).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, (await Send(admin, "PUT", root, new RoleEdit("X", "", []), builtin.Version)).StatusCode);
        var changes = await Task.WhenAll(
            Send(admin, "PUT", root + "/members", new MembersEdit([]), builtin.Version),
            Send(admin, "PUT", "users/" + adminUser.Id, new UserEdit(adminUser.Name, email, false, adminUser.Roles), adminUser.Version));
        Assert.All(changes, r => Assert.Equal(HttpStatusCode.Conflict, r.StatusCode));
        Assert.Equal(HttpStatusCode.Conflict, (await Send(admin, "PUT", "users/" + adminUser.Id,
            new UserEdit(adminUser.Name, email, true, []), adminUser.Version)).StatusCode);

        var stamp = Guid.NewGuid().ToString("N");
        var companies = (await Get<PageResult<Choice>>(admin, "companies")).Items;
        var a = companies[0].Id;
        var b = companies[1].Id;
        var finance = (await Get<PageResult<Choice>>(admin, "categories?search=Finance")).Items.Single().Id;
        var legal = (await Get<PageResult<Choice>>(admin, "categories?search=Legal")).Items.Single().Id;
        var edit = new RoleEdit("Scope " + stamp, "", [
            new(null,false,[a],false,[legal],true),new(null,false,[b],false,[finance],false)]);
        Assert.Equal(HttpStatusCode.BadRequest, (await Send(admin, "POST", "roles", edit with { Blocks = [] })).StatusCode);
        var role = await SavedId(await Send(admin, "POST", "roles", edit));
        var rolePath = "roles/" + role;
        var login = new LoginInput(stamp + "@example.test", Guid.NewGuid().ToString("N"));
        var user = await SavedId(await Send(admin, "POST", "users", new UserEdit("Fixture", login.Email, true, [role], login.Password)));
        var userPath = "users/" + user;
        var record = await Get<UserView>(admin, userPath);
        var current = await Get<RoleView>(admin, rolePath);
        Assert.Equal(HttpStatusCode.Conflict, (await Send(admin, "DELETE", rolePath, null, current.Version)).StatusCode);
        var disabled = new UserEdit(record.Name, record.Email, false, record.Roles);
        await SavedId(await Send(admin, "PUT", userPath, disabled, record.Version));
        Assert.Equal(HttpStatusCode.Conflict, (await Send(admin, "DELETE", rolePath, null, current.Version)).StatusCode);
        var disabledRecord = await Get<UserView>(admin, userPath);
        await SavedId(await Send(admin, "PUT", userPath, disabled with { Enabled = true }, disabledRecord.Version));
        record = await Get<UserView>(admin, userPath);
        Assert.Equal(HttpStatusCode.PreconditionFailed, (await Send(admin, "PUT", rolePath, edit, current.Version - 1)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await Send(staff, "POST", "auth/login", login)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await staff.GetAsync("/api/v1/users", Token)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await Send(staff, "PUT", "system-settings", update, brand.Version)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await staff.GetAsync("/api/v1/system-settings", Token)).StatusCode);
        var mine = await Get<PersonalAccess>(staff, "auth/me/access");
        Assert.Equal(2, mine.Grants.Length);
        Assert.All(mine.Firms, firm => Assert.True(firm.Id == a || firm.Id == b));
        Assert.All(mine.Groups, category => Assert.True(category.Id == finance || category.Id == legal));
        Assert.DoesNotContain("Users and roles", (await Get<Account>(staff, "auth/me")).Menu);
        var scope = await AccessEngine.Load(db, user);
        Assert.False(scope.CanAccessCategory(a, finance));
        Assert.True(scope.CanAccessItem(b, [finance, legal]));
        Assert.True(scope.CanEditProfile(a));
        Assert.True(scope.CanViewCompany(b));
        Assert.False(scope.CanEditProfile(b));
        Assert.True(await AccessEngine.EligibleRecipient(db, user, role, b, [finance]));
        Assert.Equal(new[] { finance }, scope.Manageable(b, await DirectoryData.Choices(db, true)).Select(c => c.Id).ToArray());
        Assert.Equal(2, (await Get<AccessScope>(admin, userPath + "/effective-access")).Grants.Length);
        var copy = await SavedId(await Send(admin, "POST", rolePath + "/duplicate", new CopyRole("Copy " + stamp), current.Version));
        var duplicate = await Get<RoleView>(admin, "roles/" + copy);
        Assert.Empty(duplicate.Users);
        Assert.Equal(2, duplicate.Blocks.Length);
        await SavedId(await Send(admin, "DELETE", "roles/" + copy, null, duplicate.Version));

        var retired = (Guid)(await Sql(db, "INSERT INTO categories(name) VALUES(@name) RETURNING id", ("name", "Retired " + stamp)).ExecuteScalarAsync(Token))!;
        var limited = new RoleEdit("Legacy " + stamp, "", [new(null, false, [a], false, [retired], false)]);
        var legacyPath = "roles/" + await SavedId(await Send(admin, "POST", "roles", limited));
        var legacy = await Get<RoleView>(admin, legacyPath);
        await Sql(db, "UPDATE categories SET active=false WHERE id=@id", ("id", retired)).ExecuteNonQueryAsync(Token);
        Assert.Equal(HttpStatusCode.BadRequest, (await Send(admin, "POST", legacyPath + "/duplicate", new CopyRole("Forbidden " + stamp), legacy.Version)).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await Send(admin, "PUT", legacyPath,
            limited with { Blocks = [legacy.Blocks[0] with { Companies = [a, b] }] }, legacy.Version)).StatusCode);
        await SavedId(await Send(admin, "PUT", legacyPath, limited with { Description = "Existing grant", Blocks = legacy.Blocks }, legacy.Version));
        var kept = await Get<RoleView>(admin, legacyPath);
        Assert.Contains(retired, kept.Blocks[0].Categories);
        await SavedId(await Send(admin, "DELETE", legacyPath, null, kept.Version));

        await using (var tx = await db.BeginTransactionAsync(Token))
        {
            var error = await Assert.ThrowsAsync<PostgresException>(() => Sql(db, "DELETE FROM categories WHERE id=@id", ("id", finance)).ExecuteNonQueryAsync(Token));
            Assert.Equal(PostgresErrorCodes.RestrictViolation, error.SqlState);
            await tx.RollbackAsync(Token);
        }
        var all = await SavedId(await Send(admin, "POST", "roles", new RoleEdit("All " + stamp, "", [new(null, true, [], true, [], false)])));
        var body = new UserEdit("Fixture", login.Email, true, [role, all]);
        await SavedId(await Send(admin, "PUT", userPath, body, record.Version));
        Assert.Equal(HttpStatusCode.PreconditionFailed, (await Send(admin, "PUT", userPath, body, record.Version)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await staff.GetAsync("/api/v1/roles", Token)).StatusCode);
        await using (var tx = await db.BeginTransactionAsync(Token))
        {
            var future = (Guid)(await Sql(db, "INSERT INTO categories(name) VALUES(@name) RETURNING id", ("name", stamp)).ExecuteScalarAsync(Token))!;
            var company = (Guid)(await Sql(db, "INSERT INTO companies(name) VALUES(@name) RETURNING id", ("name", stamp)).ExecuteScalarAsync(Token))!;
            var combined = await AccessEngine.Load(db, user);
            Assert.True(combined.CanAccessCategory(company, future));
            Assert.True(combined.CanEditProfile(a));
            Assert.False(combined.CanEditProfile(b));
            await Sql(db, "UPDATE categories SET active=false WHERE id=@id", ("id", finance)).ExecuteNonQueryAsync(Token);
            Assert.True(combined.CanAccessCategory(b, finance));
            Assert.DoesNotContain(combined.Manageable(b, await DirectoryData.Choices(db, true)), c => c.Id == finance);
            await tx.RollbackAsync(Token);
        }
        await SavedId(await Send(admin, "PUT", rolePath + "/members", new MembersEdit([]), current.Version));
        Assert.False(await AccessEngine.EligibleRecipient(db, user, role, b, [finance]));
        var everyone = await Get<RoleView>(admin, "roles/" + all);
        await SavedId(await Send(admin, "PUT", "roles/" + all + "/members", new MembersEdit([]), everyone.Version));
        Assert.False((await AccessEngine.Load(db, user)).CanAccessItem(b, [finance, legal]));
        Assert.Empty((await Get<Account>(staff, "auth/me")).Menu);
        Assert.False((await Get<Account>(staff, "auth/me")).HasRoles);
        Assert.Empty((await Get<PersonalAccess>(staff, "auth/me/access")).Grants);
        Assert.True((await Get<PageResult<HistoryEntry>>(admin, rolePath + "/history")).Total >= 3);
        var noRoles = await Get<UserView>(admin, userPath);
        await SavedId(await Send(admin, "PUT", userPath, body with { Roles = [builtin.Id] }, noRoles.Version));
        Assert.Equal(HttpStatusCode.OK, (await staff.GetAsync("/api/v1/roles", Token)).StatusCode);
        var promoted = await Get<UserView>(admin, userPath);
        await SavedId(await Send(admin, "PUT", userPath, body with { Roles = [] }, promoted.Version));
        Assert.Equal(HttpStatusCode.Forbidden, (await staff.GetAsync("/api/v1/roles", Token)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await staff.GetAsync("/api/v1/master/categories",Token)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await Send(staff,"POST","master/categories",new MasterEdit("Denied",true))).StatusCode);
        await CheckMasterLists(admin, stamp);
        var reset = await Get<UserView>(admin, userPath);
        const string settingsPath = "system-settings/email";
        var route = userPath + "/reset-password";
        Assert.Equal(HttpStatusCode.Forbidden, (await staff.GetAsync("/api/v1/" + settingsPath, Token)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await Send(staff, "POST", route, null, reset.Version)).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, (await Send(admin, "POST", "users/" + adminUser.Id + "/reset-password", null, adminUser.Version)).StatusCode);
        var delivery = await Get<DeliverySettings>(admin, settingsPath);
        Assert.Equal(HttpStatusCode.BadRequest, (await Send(admin, "PUT", settingsPath, new SettingEdit("defaultPassword", "short"), delivery.Version)).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await Send(admin, "PUT", settingsPath, new SettingEdit("applicationUrl", "http://example.test"), delivery.Version)).StatusCode);
        var temporary = Guid.NewGuid().ToString("N")[..6];
        Assert.Equal(HttpStatusCode.BadRequest, (await Send(admin, "PUT", settingsPath, new SettingEdit("host","mail.example.test"), delivery.Version)).StatusCode);
        foreach (var item in new SettingEdit[] { new("senderEmail","sender@example.test"), new("applicationUrl","https://app.example.test"),
            new("defaultPassword",temporary) })
        {
            var response = await Send(admin, "PUT", settingsPath, item, delivery.Version);
            Assert.Equal(HttpStatusCode.OK, response.StatusCode);
            var text = await response.Content.ReadAsStringAsync(Token);
            Assert.DoesNotContain("smtp", text);
            Assert.DoesNotContain(temporary, text);
            delivery = (await response.Content.ReadFromJsonAsync<DeliverySettings>(Token))!;
        }
        Assert.True(delivery.HasDefault);
        Assert.True((bool)(await Sql(db, "SELECT reset_secret<>@p FROM security_email_settings",
            ("p",temporary)).ExecuteScalarAsync(Token))!);
        Assert.Equal(HttpStatusCode.NoContent, (await Send(admin, "POST", "system-settings/test-email")).StatusCode);
        Assert.Equal(email, inbox.To);
        Assert.DoesNotContain(temporary, inbox.Body);
        inbox.Fail = true;
        Assert.Equal(HttpStatusCode.Conflict, (await Send(admin, "POST", route, null, reset.Version)).StatusCode);
        Assert.Equal(reset.Version, (await Get<UserView>(admin, userPath)).Version);
        Assert.Equal(HttpStatusCode.OK, (await staff.GetAsync("/api/v1/auth/me", Token)).StatusCode);
        inbox.Fail = false;
        await SavedId(await Send(admin, "POST", route, null, reset.Version));
        Assert.Equal(login.Email, inbox.To);
        Assert.Contains(temporary, inbox.Body);
        Assert.Contains("https://app.example.test/sign-in", inbox.Body);
        Assert.Equal(HttpStatusCode.PreconditionFailed, (await Send(admin, "POST", route, null, reset.Version)).StatusCode);
        Assert.Equal(2, inbox.Count);
        Assert.Equal(HttpStatusCode.Unauthorized, (await staff.GetAsync("/api/v1/auth/me", Token)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await Send(staff, "POST", "auth/login", new LoginInput(login.Email, temporary))).StatusCode);
        Assert.False((await Get<Account>(staff, "auth/me")).MustChangePassword);
        Assert.Equal(HttpStatusCode.OK, (await staff.GetAsync("/api/v1/auth/me/access", Token)).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await Send(staff, "POST", "auth/change-password", new PasswordInput(temporary,temporary))).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await Send(staff, "POST", "auth/change-password", new PasswordInput(temporary,login.Password))).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await Send(staff, "POST", "auth/login", new LoginInput(login.Email,temporary))).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await Send(staff, "POST", "auth/login", login)).StatusCode);
        Assert.False((await Get<Account>(staff, "auth/me")).MustChangePassword);
        var last = await Get<UserView>(admin, userPath);
        await SavedId(await Send(admin, "PUT", userPath, body with { Enabled = false, Roles = [] }, last.Version));
        foreach (var id in new[] { role, all })
        {
            var empty = await Get<RoleView>(admin, "roles/" + id);
            await SavedId(await Send(admin, "DELETE", "roles/" + id, null, empty.Version));
        }
    }
}

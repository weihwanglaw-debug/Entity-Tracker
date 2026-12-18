using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Antiforgery;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.OpenApi;
using Microsoft.OpenApi;
using Npgsql;

var builder = WebApplication.CreateBuilder(new WebApplicationOptions { Args = args, WebRootPath = "../web/dist" });
var config = builder.Configuration;
var localMail = new ConfigurationBuilder()
    .SetBasePath(Path.GetFullPath("..", builder.Environment.ContentRootPath))
    .AddJsonFile(".local/appsettings.json", optional: true)
    .Build();
builder.Services.AddSingleton(localMail.GetSection("Email:Smtp").Get<SmtpSettings>() ?? new SmtpSettings());
var security = config.GetRequiredSection("Security").Get<Security>()!;
var credentials = new Credentials(security);
var export = args.Contains("export-openapi");
var connectionString = config.GetConnectionString("EntityHub") ??
    (export ? "Host=localhost;Database=entityhub" : throw new InvalidOperationException("Run scripts/setup.ps1 or configure ConnectionStrings__EntityHub."));
var database = new NpgsqlConnectionStringBuilder(connectionString).Database;
if (database is not ("entityhub" or "entityhub_test")) throw new InvalidOperationException("Unexpected database name.");
await using var db = NpgsqlDataSource.Create(connectionString);
if (args.Contains("migrate")) { await Database.Migrate(db); return; }
if (args.Contains("seed"))
{
    Console.InputEncoding = System.Text.Encoding.UTF8;
    var email = Console.ReadLine()!;
    var password = Console.ReadLine()!;
    await Database.Seed(db, email, password, credentials);
    return;
}

builder.Services.AddScoped<AdminStore>();
builder.Services.AddSingleton<IEmailService, EmailService>();
builder.Services.AddSingleton(db);
builder.Services.AddSingleton(security);
builder.Services.AddSingleton<ICredentials>(credentials);
builder.Services.AddSingleton<Accounts>();
builder.Services.AddProblemDetails();
builder.Services.AddOpenApi(options =>
{
    options.AddOperationTransformer((operation, context, _) =>
    {
        if (context.Description.HttpMethod is "POST" or "PUT" or "DELETE")
        {
            operation.Parameters ??= [];
            if (context.Description.RelativePath!.Contains("{id") || context.Description.HttpMethod == "PUT")
                operation.Parameters.Add(new OpenApiParameter { Name="If-Match", In=ParameterLocation.Header, Required=true,
                    Description="Current record version", Schema=new OpenApiSchema { Type=JsonSchemaType.String } });
            operation.Parameters.Add(new OpenApiParameter
            {
                Name = "X-CSRF", In = ParameterLocation.Header, Required = true,
                Description = "Obtain from GET /api/v1/auth/csrf using the same cookie session.",
                Schema = new OpenApiSchema { Type = JsonSchemaType.String }
            });
        }
        return Task.CompletedTask;
    });
});
builder.Services.AddAuthentication(CookieAuthenticationDefaults.AuthenticationScheme).AddCookie(o =>
{
    o.Cookie.Name = "__Host-entityhub";
    o.Cookie.HttpOnly = true;
    o.Cookie.SameSite = SameSiteMode.Strict;
    o.Cookie.SecurePolicy = CookieSecurePolicy.Always;
    o.SlidingExpiration = false;
    o.Events.OnValidatePrincipal = SessionAccess.Validate;
    o.Events.OnRedirectToLogin = c => { c.Response.StatusCode = 401; return Task.CompletedTask; };
    o.Events.OnRedirectToAccessDenied = c => { c.Response.StatusCode = 403; return Task.CompletedTask; };
});
builder.Services.AddAuthorization(o => o.AddPolicy("Admin", p => p.RequireRole("system_admin")));
builder.Services.AddAntiforgery(o =>
{
    o.HeaderName = "X-CSRF";
    o.Cookie.SecurePolicy = CookieSecurePolicy.Always;
    o.Cookie.SameSite = SameSiteMode.Strict;
});
builder.Services.AddRateLimiter(o =>
{
    o.RejectionStatusCode = 429;
    o.AddPolicy("credentials", context => RateLimitPartition.GetFixedWindowLimiter(
        context.Connection.RemoteIpAddress?.ToString() ?? "local",
        _ => new FixedWindowRateLimiterOptions { PermitLimit = 30, Window = TimeSpan.FromMinutes(1) }));
});


var app = builder.Build();
app.UseExceptionHandler();
app.UseStatusCodePages();
app.UseHttpsRedirection();
app.UseStaticFiles();
app.UseRouting();
app.UseRateLimiter();
app.UseAuthentication();
app.UseAuthorization();
app.Use(async (context, next) =>
{
    if (context.Request.Path.StartsWithSegments("/api"))
    {
        context.Response.Headers.CacheControl = "no-store";
        if (!HttpMethods.IsGet(context.Request.Method) &&
            !await context.RequestServices.GetRequiredService<IAntiforgery>().IsRequestValidAsync(context))
        {
            await Results.Problem(statusCode: 400, title: "Refresh the page and try again.").ExecuteAsync(context);
            return;
        }
    }
    await next();
});
var group = app.MapGroup("/api/v1").RequireAuthorization();
group.MapGet("/app-config", async (NpgsqlDataSource source) =>
{
    await using var connection = await source.OpenConnectionAsync();
    var brand = await SystemBrand.Read(connection);
    return new Config(brand.ProductName, security.MinimumLength, security.MaximumLength, brand.CompanyName, brand.HasLogo, brand.Version);
})
    .AllowAnonymous().WithName("AppConfig");
group.MapGet("/auth/csrf", (HttpContext c, IAntiforgery csrf) => new Csrf(csrf.GetAndStoreTokens(c).RequestToken!))
    .AllowAnonymous().WithName("GetCsrf");
group.MapPost("/auth/login", (LoginInput input, HttpContext c, Accounts accounts) => accounts.Login(input, c))
    .AllowAnonymous().RequireRateLimiting("credentials").WithName("Login").Produces(204).ProducesProblem(401).ProducesProblem(429).ProducesValidationProblem();
group.MapGet("/auth/me", (HttpContext c) => Accounts.Current(c.User)).WithName("CurrentUser").ProducesProblem(401);
group.MapPost("/auth/logout", (HttpContext c, Accounts accounts) => accounts.Logout(c))
    .WithName("Logout").Produces(204).ProducesProblem(401).ProducesProblem(400);
group.MapPost("/auth/change-password", (PasswordInput input, HttpContext c, Accounts accounts) => accounts.Change(input, c))
    .RequireRateLimiting("credentials").WithName("ChangePassword").Produces(204).ProducesProblem(401).ProducesValidationProblem().ProducesProblem(429);
group.MapGet("/auth/me/access", SystemBrand.Personal).RequireAuthorization(p => p.RequireAuthenticatedUser().RequireAssertion(c => !c.User.HasClaim("change", "required"))).WithName("MyAccess").ProducesProblem(401).ProducesProblem(403);
group.MapGet("/branding/logo", SystemBrand.Logo).AllowAnonymous().WithName("BrandLogo").Produces(200,contentType:"image/png").ProducesProblem(404);
group.MapAdmin();
app.MapFallbackToFile("/master/{*path:nonfile}", "index.html");
app.MapFallbackToFile("/settings", "index.html");
app.MapFallbackToFile("/account", "index.html");
app.MapFallbackToFile("/admin/{*path:nonfile}", "index.html");
app.MapFallbackToFile("/", "index.html");
app.MapFallbackToFile("/sign-in", "index.html");
app.MapFallbackToFile("/change-password", "index.html");
if (export)
{
    app.Urls.Clear();
    app.Urls.Add("http://127.0.0.1:0");
    await app.StartAsync();
    using var scope = app.Services.CreateScope();
    var document = await scope.ServiceProvider.GetRequiredKeyedService<IOpenApiDocumentProvider>("v1").GetOpenApiDocumentAsync(default);
    document.Servers?.Clear();
    if (document.Paths.Count == 0) throw new InvalidOperationException("No endpoints discovered.");
    await File.WriteAllTextAsync("../openapi/entityhub-v1.json", await document.SerializeAsJsonAsync(OpenApiSpecVersion.OpenApi3_1));
    await app.StopAsync();
    return;
}
await app.RunAsync();

public partial class Program;

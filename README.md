# Entity Tracker

Steps A and B provide a React application and an ASP.NET Core 10 API on PostgreSQL 18. System administrators can open Admin to manage users and access. Master lists and other modules are unavailable.

## Admin workflow

1. Open Admin → Roles and access. Add a role, choose companies and categories in each access block and save. All selections include future additions.
2. Open Admin → Users. Add a user with an initial password, assign roles and save. The saved access summary shows the source role for each grant.
3. Use the Users tab of a role to edit membership, or assign roles on a user profile. Save one tab before switching. History shows membership and access changes. Empty ordinary roles can be deleted.
4. Use My account to return to sign-out and password controls. Disabled accounts lose access. Users without roles can manage their own password but have no business access.

This step seeds four fictional companies and eight categories for selection.

## Canonical files

Use AGENTS.md, docs/company-tracking-system-requirements.md and design/ at the project root. The files/ export, both mockup directories, the root requirements duplicate, prototype documents and canvas instructions are archived and ignored by Git. The sole stylesheet change is the --scrim token.

## Windows setup

Use PowerShell 7 from the project root, Node 24 with npm, .NET SDK 10, PostgreSQL 18 on loopback and Edge for browser tests. Use a trusted local ASP.NET HTTPS development certificate. Keep all secrets outside source control.

1. Run `dotnet restore --locked-mode` and `npm --prefix web ci`.
2. Run `./scripts/setup.ps1`. It checks for conflicting databases and roles, creates entityhub and entityhub_test, applies migrations and grants restricted permissions. It uses the local postgres password file or prompts for the PostgreSQL password. Application connection strings are encrypted for the current Windows user in the ignored .local directory. Preserve those files.
3. Enter a fictional administrator email and a private password of 6–128 characters twice. If provisioning was already completed, run `./scripts/seed.ps1` alone. Rerunning seeding does not reset credentials.
4. Run `npm --prefix web run build` then `./scripts/run.ps1`. Open https://localhost:7143. Stop with Ctrl+C.

The application reads ProductName and security settings from api/appsettings.json. It uses secure same-origin cookies. Never serve the repository as a static directory. Only web/dist is served by the API. No hosting, email delivery or identity provider is configured.

## Development and verification

- Run `./scripts/verify.ps1` after setup. It builds, regenerates the OpenAPI contract and TypeScript SDK, detects tracked drift, lints, checks styling and types, builds the UI and runs PostgreSQL and Edge tests. It uses a dedicated test administrator with a randomly generated, locally encrypted password. Reserve the test database for this suite.
- Run `./scripts/generate-client.ps1` when API contracts change. Commit the specification and generated client together. Fetch an anti-forgery token before each POST and send it in X-CSRF with the same-origin cookies.
- Run `./scripts/migrate.ps1` after rebuilding the API when new migration files are added. Setup also reapplies grants. See docs/data-model.md.
- Standalone checks include `npm --prefix web run lint`, `npm --prefix web run typecheck`, `dotnet build`, `npm --prefix web audit` and `dotnet list package --vulnerable --include-transitive`.
- The browser suite compares the shared shell and all four Admin screens against references 01, 08, 16, 17 and 18 at 1024, 1360 and 1440 pixels. Screenshots are under web/test-results. It blocks the external font request in both views to compare the same fallback font. Sign-in and password forms have no dedicated reference.
- To roll back code, revert the reviewed commit. Preserve database files, local encrypted credentials and backups. No reset endpoint exists.

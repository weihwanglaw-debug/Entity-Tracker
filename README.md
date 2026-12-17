# Entity Tracker

Step A provides a React account shell and an ASP.NET Core 10 API on PostgreSQL 18. Users can sign in, change their own password and sign out. Navigation is unavailable until the relevant modules are approved.

## Canonical files

Use AGENTS.md, docs/company-tracking-system-requirements.md and design/ at the project root. The files/ export, both mockup directories, the root requirements duplicate, prototype documents and canvas instructions are archived and ignored by Git. The sole stylesheet change is the --scrim token.

## Windows setup

Use PowerShell 7 from the project root, Node 24 with npm, .NET SDK 10, PostgreSQL 18 on loopback and Edge for browser tests. Use a trusted local ASP.NET HTTPS development certificate. Keep all secrets outside source control.

1. Run `dotnet restore --locked-mode` and `npm --prefix web ci`.
2. Run `./scripts/setup.ps1`. It checks for conflicting databases and roles, creates entityhub and entityhub_test, applies migrations and grants restricted permissions. It uses the local postgres password file or prompts for the PostgreSQL password. Application connection strings are encrypted for the current Windows user in the ignored .local directory. Preserve those files.
3. Enter a fictional administrator email and a private password of 15–128 characters twice. If provisioning was already completed, run `./scripts/seed.ps1` alone. Rerunning seeding does not reset credentials.
4. Run `npm --prefix web run build` then `./scripts/run.ps1`. Open https://localhost:7143. Stop with Ctrl+C.

The application reads ProductName and security settings from api/appsettings.json. It uses secure same-origin cookies. Never serve the repository as a static directory. Only web/dist is served by the API. No hosting, email delivery or identity provider is configured.

## Development and verification

- Run `./scripts/verify.ps1` after setup. It builds, regenerates the OpenAPI contract and TypeScript SDK, detects tracked drift, lints, checks styling and types, builds the UI and runs PostgreSQL and Edge tests. It uses a dedicated test administrator with a randomly generated, locally encrypted password. Reserve the test database for this suite.
- Run `./scripts/generate-client.ps1` when API contracts change. Commit the specification and generated client together. Fetch an anti-forgery token before each POST and send it in X-CSRF with the same-origin cookies.
- Run `./scripts/migrate.ps1` after rebuilding the API when new migration files are added. Setup also reapplies grants. See docs/data-model.md.
- Standalone checks include `npm --prefix web run lint`, `npm --prefix web run typecheck`, `dotnet build`, `npm --prefix web audit` and `dotnet list package --vulnerable --include-transitive`.
- The browser suite compares shared shell geometry and styling at 1024, 1360 and 1440 pixels. Screenshots are under web/test-results. It blocks the external font request in both views to compare the same fallback font. Sign-in and password forms have no dedicated reference.
- To roll back code, revert the reviewed commit. Preserve database files, local encrypted credentials and backups. No reset endpoint exists.

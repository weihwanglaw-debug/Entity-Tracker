# EntityHub

Steps A, B and C provide a React application and an ASP.NET Core 10 API on PostgreSQL 18. System administrators can open Users and roles to manage users and access. Master lists and Master setup are available to System administrators. Other business modules are unavailable.

## Review guide

Read the [decision register](docs/company-tracking-system-requirements.md#decision-register) first. It records which earlier proposals changed and which choices still need review. The [delivery scope](docs/company-tracking-system-requirements.md#delivery-scope) separates Phase 1 from the wider product catalogue. **Phase 2 is proposed and awaits approval.** See the [design guide](design/README.md) for intentional differences from prototype screens and the [data model](docs/data-model.md) for migration history.

### Phase 1 checkpoints

| Review checkpoint | Commits | Delivered |
|---|---|---|
| A | `5177d4b`, `a8390a1` | Foundation, authentication, database and six-character minimum |
| B | `69cf7e0` | Users, roles, access blocks, role history and company lookup |
| B follow-ups | `7c7f81b`, `5ddae5d`, `2b6efba` | Account navigation, branding, shared dialogs, reset emails and local SMTP settings |
| C | `77de79f`, `3da71e2` | Five master lists, followed by category filtering and removal of document groups |

The project paused for review after A, B and C. The user authorised B after A and requested C together with the revised reset workflow. Git records the changes. The review exchanges took place in the project conversation. These checkpoints do not constitute production approval.

### Implemented controls

| Control | Behaviour | Where to verify |
|---|---|---|
| Sign-in | Wrong email and wrong password produce the same message. Five failures for a normalised email within 15 minutes trigger a 15-minute lock. Login and change-password requests share a limit of 30 requests per minute per source IP. | [Security settings](api/appsettings.json), [accounts](api/authentication/Accounts.cs), [rate limiter](api/Program.cs) |
| Credentials and sessions | Salted password hashes, secure HTTP-only cookies, 30-minute inactivity timeout and eight-hour absolute expiry. Password changes and successful resets invalidate prior sessions. | [Credentials](api/authentication/Credentials.cs), [session validation](api/access/SessionAccess.cs), [foundation tests](tests/api/FoundationTests.cs) |
| Administrator continuity | User and role changes share a transaction lock. The server refuses changes that would leave no active System administrator able to sign in. | [Admin store](api/admin/AdminStore.cs), [administrator tests](tests/api/AdminTests.cs) |
| Concurrent edits | Versioned writes use `If-Match`. A stale edit returns HTTP 412. The dialog offers Cancel to keep edits or Reload latest to discard them. | [Dialog](web/src/components/Modal.tsx), [browser tests](web/tests/foundation.spec.ts) |
| Branding | The browser accepts PNG, JPEG or WebP up to 5 MB and converts to PNG at most 384 pixels on each side. The server independently checks PNG content, dimensions up to 512 × 512 and size up to 1 MiB. | [Editor](web/src/features/settings/Settings.tsx), [server validation](api/settings/Branding.cs) |

### Risks before production

- **Account takeover.** The six-character minimum and shared reset password are approved simplicity choices. Anyone who learns the shared password and knows another reset user's email can sign in until that user changes it. The password appears in the email body and has no automatic expiry. Review stronger minimums and individual short-lived reset credentials before storing sensitive records.
- **Mail and secrets.** STARTTLS protects submission to the relay. Copies of the email may persist. Local SMTP credentials are readable to anyone who can read the JSON file. Restrict file and backup access. Database commit and SMTP acceptance can diverge as described below.
- **Sample data.** Setup and migrations can populate fictional companies, categories and master records even outside the test environment. Review DEC-011 before production. Separating production provisioning from sample seeding remains pending.

## Admin workflow

1. Open Users and roles → Roles and access. Add a role, choose companies and categories in each access block and save. All selections include future additions.
2. Open Users and roles → Users. Add a user with an initial password, assign roles and save. The saved access summary shows the source role for each grant.
3. Use the Users tab of a role to edit membership, or assign roles on a user profile. Save one tab before switching. History shows membership and access changes. Empty ordinary roles can be deleted.
4. Select your name in the header to review your own roles, companies, categories and profile permissions or change your password. Sign out from the header. Accounts without roles see a no-access screen with a sign-out button.
5. Open Master setup → Branding to set the system name, optional company name and logo. Branding appears on the public sign-in screen. Use a PNG, JPEG or WebP up to 5 MB. The footer uses the system name until you enter a company name. A placeholder icon stands in for a missing logo.

Leaving an edited record offers Keep editing or Discard. Explicit Cancel discards edits immediately. Closing or refreshing a tab with edits uses the browser warning.

## Master lists

Open Master lists from the sidebar. Use the tabs to switch lists. Add opens a row at the top for categories, obligation types, document types and service providers. Edit changes a row in place. Save applies the change. Use Inactive to preserve an entry and its existing references. Delete requires confirmation. Categories referenced by access blocks or default selections cannot be deleted.

Document types appear alphabetically. Use Add category to assign multiple categories. Filter by any one of them alongside name search and status. Inactive categories remain available as filters for existing assignments. An expiry date and a maximum age are mutually exclusive. The sample Certificate of Incumbency uses 90 days. Certificate of Incorporation is an ordinary active document type. Obligation types allow one optional default category.

Open a reminder type to change its timing. Put the largest lead time first, with no duplicate starts. Zero denotes the due date. Repeat intervals and optional escalation must be positive. No recipients are stored here. There are no open tasks in Phase 1. Active providers show upcoming expiry within 60 days and expired contracts on the list. No background mail, task scheduling or company assignment UI is included.

Initial data includes four fictional companies, eight categories, nine obligation types, seventeen document types, four reminder schedules and two fictional providers. Migration 006 loads the master seed once. Running migrations again preserves edits and deletions.

## Canonical files

Use AGENTS.md, docs/company-tracking-system-requirements.md and design/ at the project root. The files/ export, both mockup directories, the root requirements duplicate, prototype documents and canvas instructions are archived and ignored by Git. The shared stylesheet includes the authentication, responsive navigation and dialog patterns. Icons use lucide-react 1.94.0 (ISC).

## Windows setup

Use PowerShell 7 from the project root, Node 24 with npm, .NET SDK 10, PostgreSQL 18 on loopback and Edge for browser tests. Use a trusted local ASP.NET HTTPS development certificate. Keep all secrets outside source control.

1. Run `dotnet restore --locked-mode` and `npm --prefix web ci`.
2. Run `./scripts/setup.ps1`. It checks for conflicting databases and roles, creates entityhub and entityhub_test, applies migrations and grants restricted permissions. It uses the local postgres password file or prompts for the PostgreSQL password. Application connection strings are encrypted for the current Windows user in the ignored .local directory. Preserve those files.
3. Enter a fictional administrator email and a private password of 6–128 characters twice. If provisioning was already completed, run `./scripts/seed.ps1` alone. Rerunning seeding does not reset credentials.
4. Run `npm --prefix web run build` then `./scripts/run.ps1`. Open https://localhost:7143. Stop with Ctrl+C.

The application reads branding from PostgreSQL and security settings from api/appsettings.json. Existing installations must apply migrations through 007 before starting this release. It uses secure same-origin cookies. Never serve the repository as a static directory. Only web/dist is served by the API. Hosting and external identity providers remain unconfigured. Only test and reset email are supported.

## Password resets and email

Under Master setup, use the pencil on each row, then the check mark to save or the cross to cancel. Configure the following before resetting anyone's password.

1. Under Security enter a shared default password (6–128 characters). No default is shipped. Every recipient learns this password, so any recipient could access another account awaiting a password change if they know its email address. Use only in an environment where this risk is acceptable.
2. Set Email.Smtp in the ignored project-root file .local/appsettings.json. Use Host (mail.smtp2go.com), Port (2525), Username, Password and EnableSsl (true for mandatory STARTTLS). Protect the file with Windows account permissions. Restart the API after changing it. No credentials are shipped.
3. Set the verified sender email, optional sender name and HTTPS base URL reachable by users. A localhost URL works only on the computer hosting the application.
4. Send test email submits a message to your signed-in address after confirmation. Check the inbox. Server acceptance alone does not guarantee delivery.
5. In Users and roles use Reset password on another active user’s row or profile and confirm after reviewing the saved email. The service sends the shared password in plain text inside the email. Existing sessions stop working on success. The email recommends changing the password in My account. Users can continue with the shared password indefinitely. If SMTP submission fails the password update rolls back. A timeout or database commit failure can leave an email in transit without a completed reset. Verify the outcome before retrying.

Changing the default affects subsequent resets only. Preserve the ASP.NET Core Data Protection key ring with the hosting identity. If keys are lost, re-enter protected settings. Never commit credentials or key material.

## Development and verification

- Run `./scripts/verify.ps1` after setup. It builds, regenerates the OpenAPI contract and TypeScript SDK, detects tracked drift, lints, checks styling and types, builds the UI and runs PostgreSQL and Edge tests. It uses a dedicated test administrator with a randomly generated, locally encrypted password. Reserve the test database for this suite.
- Run `./scripts/generate-client.ps1` when API contracts change. Commit the specification and generated client together. Fetch an anti-forgery token before each write and send it in X-CSRF with the same-origin cookies.
- Run `./scripts/migrate.ps1` after rebuilding the API when new migration files are added. Setup also reapplies grants. See docs/data-model.md.
- Standalone checks include `npm --prefix web run lint`, `npm --prefix web run typecheck`, `dotnet build`, `npm --prefix web audit` and `dotnet list package --vulnerable --include-transitive`.
- The browser suite compares the four user and role screens with the original design references at 1024, 1360 and 1440 pixels. It also checks master reference screens 06, 15, 19, 20, 21 and 29 at 1360 pixels and checks the 390-pixel layout. Screenshots are under web/test-results. It blocks the external font request in both views to compare the same fallback font. Use the supplied authentication screenshots for visual review and design/reference/38-MessageDialogs.html for shared messages.
- To roll back code, revert the reviewed commit. Preserve database files, local encrypted credentials and backups. There is no database reset endpoint. Administrator password reset is a separate operation.

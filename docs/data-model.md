# EntityHub data model

## Current state through migration 007

See the [decision register](company-tracking-system-requirements.md#decision-register) for scope. Migration sections below describe changes at the time each migration ran. Later migrations supersede earlier behaviour.

| Data | Current storage and behaviour |
|---|---|
| Sign-in | `users.password_hash` stores a salted hash. Login failures are keyed by a digest of the normalised email. Session records contain token digests, idle activity, absolute expiry and the user security version. |
| Reset | `security_email_settings.reset_secret` is reversible using ASP.NET Core Data Protection because the server must email the shared value. Preserve the key ring. Each successful reset stores a freshly salted user hash, advances the security version and clears `must_change_password`. The email advises a change. |
| Email | Sender name, sender address and application URL remain in PostgreSQL. Migration 005 removed SMTP connection fields. Host, port, username, password and STARTTLS configuration live in ignored `.local/appsettings.json`. Never include this file in Git. |
| Branding and lists | `system_settings` supplies branding. Logos are validated PNGs. Document types use category links and have no group column after 007. |

### What runs during provisioning

1. The [migration runner](../api/database/Database.cs) applies pending SQL files in order and checks earlier checksums. The [lookup seed](../database/seed/lookups.sql) runs whenever both companies and categories are empty.
2. If this run applied 006, the runner calls the separate [master seed](../database/seed/master.sql) after schema migrations and lookup seeding, within the same transaction. Applying 007 alone does not repeat the seed. The sample rows are outside the migration SQL, but the runner invokes them automatically.
3. [Administrator setup](../scripts/seed.ps1) prompts for credentials and creates the first account only when no users exist. Skipping that step does not suppress the other seeds.

**DEC-011 is pending.** A fresh production database follows these same paths today. Back up before upgrading and review provisioning before using live data. Never edit an applied migration to change its seed behaviour.


## 001_foundation.sql · AR-13, AR-18, AR-19, NV-04

PostgreSQL 18. Apply migrations in filename order using the provisioning connection. Each batch takes a transaction advisory lock and checks SHA-256 digests of applied SQL with line endings normalised to LF. Add a migration for each change. Never edit applied migrations.

| Table | Keys and constraints | Purpose |
|---|---|---|
| schema_migrations | id primary key, checksum and applied_at | Immutable migration ledger |
| users | UUID id, unique normalised email, enabled, version and security_version | Name, email, hash, password change flag and timestamps. Password changes advance both versions. |
| roles | UUID id, unique case-insensitive name and unique nullable system_key | The reserved system_admin identifier grants administrator capabilities. Names grant no permissions. |
| user_roles | Composite user_id and role_id, optional assigned_by and assigned_at | Membership. All three IDs reference users or roles. |
| auth_sessions | SHA-256 digest of a random session identifier, user_id, security_version | Last activity, absolute expiry and revocation. Cookie contents are protected by ASP.NET Core. |
| login_attempts | SHA-256 digest of normalised email | Failure count, window start and lock expiry. Separate request limits apply per source IP. |
| admin_activity_log | Identity id, actor_id, record_id, action and timestamp | Append-only activity with optional JSON before/after values. No credentials or tokens. |

The initial administrator is created once with a prompted password. The seed transaction creates the reserved role, user, membership and creation record together. At migration 001 the runtime account could not write roles or memberships. Migration 002 adds restricted writes. The activity log remains append-only.

The application and test databases use separate login roles. Tests validate database names before writing fixtures. Fixtures use reserved example.test addresses. The test suite may accumulate disabled test users and events.

### Recovery

For a failed initial migration PostgreSQL rolls the transaction back. Before subsequent schema work, take a verified backup. Recover an applied migration with a reviewed forward correction or restore to a separate database and verify before switching. Reverting source alone does not revert data. No automatic drop or reset is provided.

## 002_access.sql · AR-01–AR-12, AR-14–AR-19, CT-01–CT-03, NV-02, NV-04

| Table | Keys and constraints | Purpose |
|---|---|---|
| companies | UUID id, unique name | Read-only company lookup |
| categories | UUID id, case-insensitive unique name, active flag, version and dates | Category lookup. Inactive entries retain existing grants. |
| role_access_blocks | UUID id, role_id, unique position per role | Persistent all_companies, all_categories and edit_profile flags |
| role_access_block_companies | Block and company composite key | Explicit company selection. Restricts company deletion. |
| role_access_block_categories | Block and category composite key | Explicit category selection. Restricts category deletion. |
| role_history | Identity id, role UUID, actor FK, time, action and JSON snapshots | Append-only membership and role changes. Role UUID survives deletion. |

The migration grants the database-specific runtime role access to the new tables, user creation and editing, role management and membership changes. It cannot set the reserved system key. The migration runner loads the fictional lookup seed when both lookup tables are empty.

Each ordinary role is saved atomically with one or more blocks. Each dimension is an explicit non-empty selection or an all flag. An inactive category can remain in its original block. That grant cannot expand to new companies or be copied into another role. All flags are evaluated at access time. The system role has implicit unrestricted access.

All administration routes require current System administrator membership. Writes share a transaction lock, recheck the caller and verify an active administrator will remain before commit. Updates, resets, duplication and deletes require the current version in If-Match. Membership edits advance versions on both affected sides. Disabling a user or changing their password invalidates previous session versions. Role changes are evaluated on the next request.

Back up the database before applying 002. Verify the archive. Roll back code separately from data. Do not drop access tables or replay the seed to undo live membership changes.

## 003_system_settings.sql · AR-13, NV-01–NV-04, UI-03

The singleton system_settings row has a fixed UUID, a required system_name (80 characters maximum), optional company_name (120 characters maximum), logo_data and logo_content_type, version, updated_at and an updated_by user reference. The migration supplies the initial name. It leaves existing users, credentials, grants and sessions untouched. The runtime role receives SELECT and UPDATE only.

GET /api/v1/app-config and GET /api/v1/branding/logo supply public branding for sign-in. GET and PUT /api/v1/system-settings require System administrator access. Writes require CSRF protection and If-Match. They increment the version and record activity without storing image bytes in the audit log. The browser converts images to PNG with a longest edge of 384 pixels or less. The server validates the PNG and limits it to 512 × 512 pixels and 1 MiB.

GET /api/v1/auth/me/access resolves role grants for the current user only. Explicit company and category IDs are resolved to names. All selections remain dynamic. No copy of the grants is stored.

Back up and verify the database before migration. To undo a branding edit, restore the previous values in System settings. For schema recovery follow the recovery procedure above.

## 004_security_email_settings.sql · AR-13, AR-18, AR-19, NV-04

**Historical behaviour.** Migration 005 supersedes the credential location and mandatory password change described here.

security_email_settings contains one row referencing the branding singleton. It has its own version, updated_at and updated_by. The runtime role can select and update it. No passwords are seeded. ASP.NET Core Data Protection protects the reset password, SMTP username and SMTP password with separate purposes. The host and port default to mail.smtp2go.com and 2525. Other columns hold the sender name, sender email and HTTPS application URL.

GET and PUT /api/v1/system-settings/email are administrator-only. GET returns configured flags for protected values. PUT edits one allowlisted key with If-Match. POST /api/v1/system-settings/test-email uses the signed-in administrator's address. POST /api/v1/users/{id}/reset-password takes the current user record version and no password body. Both writes and email actions require CSRF protection. Activity entries omit secrets and email bodies.

The reset stages a newly salted password hash, increments security_version and version, sets must_change_password and records the audit event in one transaction. SMTP submission occurs before commit with a 12-second timeout. Submission failure rolls back the reset. SMTP and PostgreSQL cannot commit atomically. An accepted message can be delayed or bounce. Preserve the key ring when restoring a verified backup. Reverting code cannot restore a user's previous password.

## 005_file_smtp.sql · AR-18, AR-19

The local JSON file now supplies the SMTP connection settings. Back up before applying 005 and provision any required credentials separately. This removes the four SMTP columns, preserving the encrypted default password, sender details, URL and version. The API rejects obsolete SMTP keys. Reset invalidates prior sessions and clears must_change_password. Changing the password is now advisory.

## 006_master_lists.sql · CT-01–CT-04, DT-01–DT-04, OB-01, OB-03, SP-01–SP-03, UI-03

The existing categories table remains the single source for roles and default categories. The application role now has write access to categories and these tables.

| Table | Fields and constraints |
|---|---|
| obligation_types | Unique name and nullable category_id with restricted deletion |
| document_types | Unique name, heading (removed in 007), needs_expiry and optional positive maximum_age_days. Expiry and maximum age cannot coexist. |
| document_type_categories | Composite document_id and category_id. Deleting the type removes its links. Referenced categories cannot be deleted. |
| reminder_types | Unique name, description, positive overdue_days and optional positive escalation_days |
| reminder_steps | Composite reminder_id and nonnegative days_before, positive repeat_days. Cascade on removal of the parent. |
| service_providers | Name, kind and jurisdiction form a unique combination. Contact, email, appointed and contract_expiry describe the relationship. Expiry cannot precede appointment. |

Each parent has a UUID, active flag, version and update timestamp. The API validates active selections, preserves existing inactive defaults, and requires a nonempty sequence of descending reminder steps. The reminder editor stores timing only. Dates use PostgreSQL date and expiry calculations use the database date. The seed runs inside the migration transaction only on initial application of 006, after the category seed.

Under /api/v1/master/{list}, GET lists, POST creates and PUT or DELETE with /{id} edits or removes a record. Lists are categories, obligation-types, document-types, reminder-types and service-providers. GET /api/v1/master/reminder-types/{id} supplies the timing editor. All operations use the administrator filter. Writes require CSRF protection, version checks for existing records, and record activity in the same transaction. Existing category and company lookups remain in use.

Back up before applying the migration. Restore a verified copy in a separate database for recovery or use a reviewed forward migration. Reverting application code alone leaves the additional tables intact.

## 007_document_categories.sql · CT-04, DT-01–DT-03, UI-03

Migration 007 drops document_types.heading. It preserves document IDs, category links, versions and expiry settings. The master seed joins new document type IDs to categories directly by the seed mapping. Existing installations do not repeat the seed.

GET /api/v1/master/document-types accepts an optional category UUID. Each match appears once, even with several categories. Search, status and category apply before alphabetical sorting and pagination. Omit the category parameter for all types. Inactive assignments remain filterable. Category selection and access rules are unchanged.

The old heading cannot be inferred reliably from multiple categories. To restore it, recover the pre-migration backup separately and match records by ID.

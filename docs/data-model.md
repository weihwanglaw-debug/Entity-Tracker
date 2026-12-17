# Entity Tracker data model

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

The initial administrator is created once with a prompted password. The seed transaction creates the reserved role, user, membership and creation record together. The runtime account has no schema privileges, no role or membership write permission and no activity-log update or delete permission.

The application and test databases use separate login roles. Tests validate database names before writing fixtures. Fixtures use reserved example.test addresses. The test suite may accumulate disabled test users and events.

### Recovery

For a failed initial migration PostgreSQL rolls the transaction back. Before subsequent schema work, take a verified backup. Recover an applied migration with a reviewed forward correction or restore to a separate database and verify before switching. Reverting source alone does not revert data. No automatic drop or reset is provided.

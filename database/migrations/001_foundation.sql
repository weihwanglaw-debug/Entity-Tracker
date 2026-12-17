CREATE TABLE IF NOT EXISTS schema_migrations (
    id text PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE users (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL, email text NOT NULL, normalized_email text GENERATED ALWAYS AS (lower(trim(email))) STORED UNIQUE,
    password_hash text NOT NULL, enabled boolean NOT NULL DEFAULT true,
    must_change_password boolean NOT NULL DEFAULT false,
    security_version bigint NOT NULL DEFAULT 1, version bigint NOT NULL DEFAULT 1,
    created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE roles (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL,
    description text, system_key text UNIQUE CHECK (system_key = 'system_admin'),
    version bigint NOT NULL DEFAULT 1, created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX roles_name ON roles(lower(trim(name)));
CREATE TABLE user_roles (
    user_id uuid NOT NULL REFERENCES users, role_id uuid NOT NULL REFERENCES roles,
    assigned_by uuid REFERENCES users, assigned_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY(user_id, role_id)
);
CREATE TABLE auth_sessions (
    token_hash text PRIMARY KEY, user_id uuid NOT NULL REFERENCES users,
    security_version bigint NOT NULL, last_seen timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL, revoked_at timestamptz
);
CREATE INDEX sessions_user ON auth_sessions(user_id);
CREATE TABLE login_attempts (
    identifier_hash text PRIMARY KEY, failures int NOT NULL,
    started_at timestamptz NOT NULL, locked_until timestamptz
);
CREATE TABLE admin_activity_log (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, actor_id uuid REFERENCES users,
    action text NOT NULL, record_id uuid, occurred_at timestamptz NOT NULL DEFAULT now(),
    old_values jsonb, new_values jsonb
);
REVOKE CREATE ON SCHEMA public FROM PUBLIC;

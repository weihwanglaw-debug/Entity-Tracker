CREATE TABLE companies (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text UNIQUE NOT NULL
);
CREATE TABLE categories (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, description text,
    active boolean NOT NULL DEFAULT true, version bigint NOT NULL DEFAULT 1,
    created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX categories_name ON categories(lower(trim(name)));
CREATE TABLE role_access_blocks (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), role_id uuid NOT NULL REFERENCES roles ON DELETE CASCADE,
    position int NOT NULL, all_companies boolean NOT NULL, all_categories boolean NOT NULL,
    edit_profile boolean NOT NULL, UNIQUE(role_id, position)
);
CREATE TABLE role_access_block_companies (
    block_id uuid NOT NULL REFERENCES role_access_blocks ON DELETE CASCADE,
    company_id uuid NOT NULL REFERENCES companies ON DELETE RESTRICT, PRIMARY KEY(block_id,company_id)
);
CREATE TABLE role_access_block_categories (
    block_id uuid NOT NULL REFERENCES role_access_blocks ON DELETE CASCADE,
    category_id uuid NOT NULL REFERENCES categories ON DELETE RESTRICT, PRIMARY KEY(block_id,category_id)
);
CREATE INDEX membership_role ON user_roles(role_id);
-- Preserve snapshots after an empty role is deleted.
CREATE TABLE role_history (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, role_id uuid NOT NULL,
    actor_id uuid NOT NULL REFERENCES users, action text NOT NULL, occurred_at timestamptz NOT NULL DEFAULT now(),
    old_values jsonb, new_values jsonb
);
CREATE INDEX history_by_role ON role_history(role_id,id DESC);

DO $$
DECLARE account text := current_database() || '_app';
BEGIN
    EXECUTE format('GRANT SELECT ON companies,categories TO %I', account);
    EXECUTE format('GRANT INSERT,UPDATE(name,email,enabled) ON users TO %I', account);
    EXECUTE format('GRANT INSERT(name,description),UPDATE(name,description,version,updated_at),DELETE ON roles TO %I', account);
    EXECUTE format('GRANT INSERT,DELETE ON user_roles TO %I', account);
    EXECUTE format('GRANT SELECT,INSERT,DELETE ON role_access_blocks,role_access_block_companies,role_access_block_categories TO %I', account);
    EXECUTE format('GRANT SELECT,INSERT ON role_history TO %I', account);
END $$;

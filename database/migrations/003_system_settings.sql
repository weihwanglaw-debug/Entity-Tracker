CREATE TABLE system_settings (
    id uuid PRIMARY KEY CHECK (id='00000000-0000-0000-0000-000000000001'),
    system_name text NOT NULL CHECK (length(trim(system_name)) BETWEEN 1 AND 80),
    company_name text NOT NULL DEFAULT '' CHECK (length(company_name)<=120),
    logo_data bytea, logo_content_type text,
    version bigint NOT NULL DEFAULT 1,
    updated_at timestamptz NOT NULL DEFAULT now(), updated_by uuid REFERENCES users,
    CHECK ((logo_data IS NULL AND logo_content_type IS NULL) OR
           (logo_data IS NOT NULL AND octet_length(logo_data)<=1048576 AND logo_content_type IS NOT DISTINCT FROM 'image/png'))
);
INSERT INTO system_settings(id,system_name) VALUES('00000000-0000-0000-0000-000000000001','Entity Tracker');
DO $$
BEGIN
    EXECUTE format('GRANT SELECT,UPDATE ON system_settings TO %I', current_database() || '_app');
END $$;

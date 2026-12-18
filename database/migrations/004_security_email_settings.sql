CREATE TABLE security_email_settings (
    id uuid PRIMARY KEY REFERENCES system_settings(id),
    version bigint NOT NULL DEFAULT 1,
    reset_secret text NOT NULL DEFAULT '',
    smtp_host text NOT NULL DEFAULT 'mail.smtp2go.com',
    smtp_port integer NOT NULL DEFAULT 2525 CHECK (smtp_port BETWEEN 1 AND 65535),
    smtp_user text NOT NULL DEFAULT '',
    smtp_secret text NOT NULL DEFAULT '',
    sender_name text NOT NULL DEFAULT '',
    sender_email text NOT NULL DEFAULT '',
    application_url text NOT NULL DEFAULT '',
    updated_at timestamptz NOT NULL DEFAULT now(),
    updated_by uuid REFERENCES users
);
INSERT INTO security_email_settings(id) SELECT id FROM system_settings;
DO $$
BEGIN
    EXECUTE format('GRANT SELECT,UPDATE ON security_email_settings TO %I', current_database() || '_app');
END $$;

ALTER TABLE security_email_settings
    DROP COLUMN smtp_host, DROP COLUMN smtp_port,
    DROP COLUMN smtp_user, DROP COLUMN smtp_secret;

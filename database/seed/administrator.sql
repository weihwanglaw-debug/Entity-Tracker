INSERT INTO roles(name, system_key, description)
VALUES ('System administrator','system_admin','Full system access') ON CONFLICT (system_key) DO NOTHING;

WITH first_admin AS (
    INSERT INTO users(name,email,password_hash)
    SELECT 'System administrator', @email, @hash
    WHERE NOT EXISTS (SELECT 1 FROM users)
    RETURNING id
), assigned AS (
    INSERT INTO user_roles(user_id,role_id)
    SELECT a.id,r.id FROM first_admin a CROSS JOIN roles r WHERE r.system_key='system_admin'
    RETURNING user_id
)
INSERT INTO admin_activity_log(actor_id,action,record_id)
SELECT user_id,'administrator.created',user_id FROM assigned;

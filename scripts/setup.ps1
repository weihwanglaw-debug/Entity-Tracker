# Run in PowerShell 7. Credentials stay local to this Windows account.
param([int]$Port = 5432, [switch]$TestOnly, [switch]$ProvisionOnly)
. "$PSScriptRoot/common.ps1"
$previous = $env:PGPASSWORD
function Invoke-ProvisionSql([string]$Database, [string]$Statement) {
    $Statement | & "$pg/psql.exe" -X -qAtw -h 127.0.0.1 -p $Port -U postgres -d $Database -v ON_ERROR_STOP=1
    Assert-Success
}
try {
    if (!$env:PGPASSWORD -and !(Test-Path "$env:APPDATA/postgresql/pgpass.conf" -PathType Leaf -ErrorAction SilentlyContinue)) {
        $env:PGPASSWORD = Read-SecretValue 'PostgreSQL postgres password'
    }
    dotnet build "$root/api"
    Assert-Success
    New-Item -ItemType Directory -Force "$root/.local" | Out-Null
    $names = if ($TestOnly) { @('entityhub_test') } else { @('entityhub','entityhub_test') }
    foreach ($name in $names) {
        $role = "${name}_app"
        $path = "$root/.local/$name.xml"
        $exists = Invoke-ProvisionSql postgres "SELECT 1 FROM pg_database WHERE datname='$name';"
        $roleExists = Invoke-ProvisionSql postgres "SELECT 1 FROM pg_roles WHERE rolname='$role';"
        if (($exists -or $roleExists) -and !(Test-Path $path)) { throw "Unmanaged $name database or role. Stopping." }
        if (!(Test-Path $path)) {
            $key = [Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
            $connection = "Host=127.0.0.1;Port=$Port;Database=$name;Username=$role;Password=$key"
            ConvertTo-SecureString $connection -AsPlainText -Force | Export-Clixml $path
        }
        $connection = Get-LocalConnection $name
        if (!$connection.StartsWith("Host=127.0.0.1;Port=$Port;Database=$name;Username=$role;Password=")) { throw 'Connection target mismatch.' }
        $key = $connection.Split('=')[-1]
        if ($key -notmatch '^[0-9A-F]{64}$') { throw 'Invalid local credential.' }
        if (!$roleExists) { Invoke-ProvisionSql postgres "CREATE ROLE $role LOGIN PASSWORD '$key';" }
        if (!$exists) { Invoke-ProvisionSql postgres "CREATE DATABASE $name;" }
        & "$PSScriptRoot/migrate.ps1" -Database $name -Port $Port
        Invoke-ProvisionSql $name "REVOKE CONNECT ON DATABASE $name FROM PUBLIC;
            GRANT CONNECT ON DATABASE $name TO $role;
            GRANT USAGE ON SCHEMA public TO $role;
            GRANT SELECT ON users,roles,user_roles TO $role;
            GRANT UPDATE(password_hash,security_version,must_change_password,updated_at,version) ON users TO $role;
            GRANT SELECT,INSERT,UPDATE ON auth_sessions TO $role;
            GRANT SELECT,INSERT,UPDATE,DELETE ON login_attempts TO $role;
            GRANT INSERT ON admin_activity_log TO $role;"
    }
    if (!$TestOnly -and !$ProvisionOnly) { & "$PSScriptRoot/seed.ps1" -Port $Port }
} finally { $env:PGPASSWORD = $previous }

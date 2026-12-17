param([ValidateSet('entityhub','entityhub_test')][string]$Database = 'entityhub',[int]$Port = 5432)
. "$PSScriptRoot/common.ps1"
$email = Read-Host 'First administrator email'
$password = Read-SecretValue 'Administrator password (15 to 128 characters)'
if ($password -cne (Read-SecretValue 'Confirm password')) { throw 'Passwords did not match.' }
Invoke-Foundation seed "Host=127.0.0.1;Port=$Port;Database=$Database;Username=postgres" @($email,$password)

param([ValidateSet('entityhub','entityhub_test')][string]$Database = 'entityhub',[int]$Port = 5432)
. "$PSScriptRoot/common.ps1"
Invoke-Foundation migrate "Host=127.0.0.1;Port=$Port;Database=$Database;Username=postgres"

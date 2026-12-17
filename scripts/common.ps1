$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$pg = Join-Path $env:ProgramFiles 'PostgreSQL\18\bin'
function Assert-Success {
    if ($LASTEXITCODE -ne 0) { throw "Command failed ($LASTEXITCODE)" }
}
function Read-SecretValue([string]$Prompt) {
    $secret = Read-Host $Prompt -AsSecureString
    try { return [Net.NetworkCredential]::new('', $secret).Password } finally { $secret.Dispose() }
}
function Get-LocalConnection([string]$Database) {
    $path = Join-Path $root ".local/$Database.xml"
    if (!(Test-Path $path)) { throw "Run setup first for $Database" }
    return [Net.NetworkCredential]::new('', (Import-Clixml $path)).Password
}
function Invoke-Foundation([string]$Command, [string]$Connection, [string[]]$Lines = @()) {
    $previous = $env:ConnectionStrings__EntityHub
    $OutputEncoding = [Text.UTF8Encoding]::new($false)
    try {
        $env:ConnectionStrings__EntityHub = $Connection
        $Lines | dotnet run --no-build --project "$root/api" -- $Command
        Assert-Success
    } finally { $env:ConnectionStrings__EntityHub = $previous }
}

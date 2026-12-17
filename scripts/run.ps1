. "$PSScriptRoot/common.ps1"
$previous = $env:ConnectionStrings__EntityHub
try {
    $env:ConnectionStrings__EntityHub = Get-LocalConnection entityhub
    dotnet run --project "$root/api" --urls https://localhost:7143
    Assert-Success
} finally { $env:ConnectionStrings__EntityHub = $previous }

param([int]$Port = 5432)
. "$PSScriptRoot/common.ps1"
$previous = $env:ConnectionStrings__EntityHub
$previousOwner = $env:ENTITYHUB_TEST_OWNER
$previousPassword = $env:ENTITYHUB_BROWSER_PASSWORD
try {
    $env:ENTITYHUB_TEST_OWNER = "Host=127.0.0.1;Port=$Port;Database=entityhub_test;Username=postgres"
    $env:ConnectionStrings__EntityHub = Get-LocalConnection entityhub_test
    if (!$env:ConnectionStrings__EntityHub.StartsWith("Host=127.0.0.1;Port=$Port;Database=entityhub_test;")) { throw 'Unexpected database' }
    dotnet build "$root/EntityHub.sln"
    Assert-Success
    & "$PSScriptRoot/generate-client.ps1"
    git -C $root diff --exit-code -- openapi web/src/api/generated
    Assert-Success
    foreach ($command in 'lint','typecheck','build') {
        npm --prefix "$root/web" run $command
        Assert-Success
    }
    $path = "$root/.local/browser.xml"
    if (!(Test-Path $path)) {
        $key = [Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(24))
        ConvertTo-SecureString $key -AsPlainText -Force | Export-Clixml $path
    }
    $env:ENTITYHUB_BROWSER_PASSWORD = Get-LocalConnection browser
    Invoke-Foundation seed $env:ENTITYHUB_TEST_OWNER @('browser@example.test',$env:ENTITYHUB_BROWSER_PASSWORD)
    dotnet test "$root/EntityHub.sln" --no-build
    Assert-Success
    npm --prefix "$root/web" run test
    Assert-Success
} finally {
    $env:ConnectionStrings__EntityHub = $previous
    $env:ENTITYHUB_TEST_OWNER = $previousOwner
    $env:ENTITYHUB_BROWSER_PASSWORD = $previousPassword
}

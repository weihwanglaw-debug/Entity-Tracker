. "$PSScriptRoot/common.ps1"
dotnet run --project "$root/api" -- export-openapi
Assert-Success
npm --prefix "$root/web" run generate
Assert-Success

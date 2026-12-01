# Prints the local administrator sign-in and the forgot-password reset value (Windows PowerShell or pwsh).
#
#   powershell -ExecutionPolicy Bypass -File scripts/show-credentials.ps1
#
# Values come from the generated secrets volume on the first start, or from .env when set there.
# Requires Docker Desktop running and the stack started at least once (docker compose up --build).
$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')

function Get-DotEnvValue([string]$File, [string]$Key) {
  if (-not (Test-Path $File)) { return '' }
  $line = Get-Content $File | Where-Object { $_ -match "^$Key=" } | Select-Object -Last 1
  if (-not $line) { return '' }
  return (($line -replace "^$Key=", '').Trim())
}

if (Test-Path '.env.production') {
  Write-Host 'Production administrator'
  Write-Host ('  Admin email:  ' + (Get-DotEnvValue '.env.production' 'ADMIN_EMAIL'))
  Write-Host '  Passwords:    in .env.production (ADMIN_PASSWORD, ADMIN_RESET_PASSWORD). Keep that file private.'
  exit 0
}

$secrets = (docker compose run --rm -T --no-deps --entrypoint cat init-secrets /secrets/secrets.env 2>$null) -join "`n"
if (-not $secrets) {
  Write-Error 'No generated secrets found. Start the stack first: docker compose up --build'
  exit 1
}

function Get-Secret([string]$Key) {
  $line = ($secrets -split "`n") | Where-Object { $_ -match "^$Key=" } | Select-Object -Last 1
  if (-not $line) { return '' }
  return (($line -replace "^$Key=", '').Trim())
}

function Pick([string]$Key) {
  $fromEnv = Get-DotEnvValue '.env' $Key
  if ($fromEnv) { return $fromEnv }
  return (Get-Secret $Key)
}

$email = Get-DotEnvValue '.env' 'ADMIN_EMAIL'
if (-not $email) { $email = 'admin@barathon.local' }
$port = Get-DotEnvValue '.env' 'HTTP_PORT'
if (-not $port) { $port = '8080' }
$site = Get-DotEnvValue '.env' 'PUBLIC_SITE_URL'
if (-not $site) { $site = "http://localhost:$port" }

Write-Host 'Local administrator'
Write-Host ('  Admin email:            ' + $email)
Write-Host ('  Admin password:         ' + (Pick 'ADMIN_PASSWORD'))
Write-Host ('  Forgot-password reset:  ' + (Pick 'ADMIN_RESET_PASSWORD'))
Write-Host '    ("forgot password" sets the admin password to the reset value and asks for a new one.)'
Write-Host ('  Sign in at:             ' + $site + '/admin')

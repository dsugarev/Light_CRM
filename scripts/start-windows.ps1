# Start the CRM on Windows (Docker Desktop). Run: .\scripts\start-windows.ps1
$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')

if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
    Write-Error 'Docker is required: https://docs.docker.com/get-docker/'
}

function New-Secret {
    $bytes = New-Object byte[] 24
    [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    -join ($bytes | ForEach-Object { $_.ToString('x2') })
}

if (-not (Test-Path .env)) {
    (Get-Content .env.example) `
        -replace '^POSTGRES_PASSWORD=.*', "POSTGRES_PASSWORD=$(New-Secret)" `
        -replace '^CRM_MIGRATOR_PASSWORD=.*', "CRM_MIGRATOR_PASSWORD=$(New-Secret)" `
        -replace '^CRM_APP_PASSWORD=.*', "CRM_APP_PASSWORD=$(New-Secret)" `
        -replace '^APP_SECRET_KEY=.*', "APP_SECRET_KEY=$(New-Secret)$(New-Secret)" `
        -replace '^APP_ENCRYPTION_KEY=.*', "APP_ENCRYPTION_KEY=$(New-Secret)$(New-Secret)" |
        Set-Content -Encoding utf8 .env
    Write-Host 'Created .env with generated passwords and secret key.'
}
# Settings added in later releases: append generated values to an existing .env.
if (-not (Select-String -Path .env -Pattern '^APP_SECRET_KEY=' -Quiet)) {
    Add-Content -Path .env -Value "`n# Added by start script`nAPP_SECRET_KEY=$(New-Secret)$(New-Secret)"
    Write-Host 'Added APP_SECRET_KEY to .env.'
}
if (-not (Select-String -Path .env -Pattern '^APP_ENCRYPTION_KEY=' -Quiet)) {
    Add-Content -Path .env -Value "`n# Added by start script`nAPP_ENCRYPTION_KEY=$(New-Secret)$(New-Secret)"
    Write-Host 'Added APP_ENCRYPTION_KEY to .env.'
}

# Version shown on System status, from git (same rules as scripts/app-version.sh).
if (Get-Command git -ErrorAction SilentlyContinue) {
    if (-not $env:APP_VERSION) {
        $tag = git describe --tags --match 'v[0-9]*' --abbrev=0 2>$null
        if ($LASTEXITCODE -eq 0 -and $tag) { $env:APP_VERSION = $tag -replace '^v', '' }
    }
    if (-not $env:APP_BUILD) {
        $sha = git rev-parse --short=7 HEAD 2>$null
        if ($LASTEXITCODE -eq 0 -and $sha) {
            if (git status --porcelain --untracked-files=no 2>$null) { $sha = "$sha-dirty" }
            $env:APP_BUILD = $sha
        }
    }
}
Write-Host "Building version $(if ($env:APP_VERSION) { $env:APP_VERSION } else { 'unknown' })."
docker compose up --build --detach
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$envFile = Get-Content .env
$port = (($envFile | Select-String '^CRM_HTTPS_PORT=(.*)').Matches.Groups[1].Value)
$siteHost = (($envFile | Select-String '^CRM_SITE_ADDRESS=(.*)').Matches.Groups[1].Value)
if (-not $port) { $port = '443' }
if (-not $siteHost) { $siteHost = 'localhost' }
$url = if ($port -eq '443') { "https://$siteHost" } else { "https://${siteHost}:$port" }

Write-Host 'Waiting for the CRM to become ready...'
for ($i = 0; $i -lt 90; $i++) {
    curl.exe --silent --fail --insecure "$url/api/health/ready" *> $null
    if ($LASTEXITCODE -eq 0) {
        Write-Host "CRM is running at $url"
        exit 0
    }
    Start-Sleep -Seconds 2
}
Write-Error 'The CRM did not become ready in time. Check: docker compose logs'

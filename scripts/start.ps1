# Start the AI Arcade natively on Windows (developer build without Docker).
# Every service binds to 127.0.0.1. Logs go to data\logs, process IDs to data\pids.txt.
#   powershell -ExecutionPolicy Bypass -File scripts\start.ps1
#   powershell -ExecutionPolicy Bypass -File scripts\stop.ps1
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

if (-not (Test-Path "$Root\.env")) { Write-Host "No .env found. Copy .env.example to .env and fill it in first."; exit 1 }

# Read the *_PYTHON settings from .env; fall back to the conda env of the same name, then a .venv in the folder.
$envValues = @{}
Get-Content "$Root\.env" | ForEach-Object {
    if ($_ -match '^\s*([A-Z_]+)\s*=\s*(.*)$') { $envValues[$Matches[1]] = $Matches[2].Trim().Trim('"') }
}
function Find-Python($service, $setting) {
    if ($envValues[$setting]) { return $envValues[$setting] }
    $conda = Join-Path $env:USERPROFILE ".conda\envs\arcade_$service\python.exe"
    if (Test-Path $conda) { return $conda }
    $venv = Join-Path $Root "$service\.venv\Scripts\python.exe"
    if (Test-Path $venv) { return $venv }
    throw "No Python found for $service. Set $setting in .env (see DEVELOPING.md)."
}

$services = @(
    @{ name = "mystery"; setting = "MYSTERY_PYTHON"; envname = "mystery"; port = 8301 },
    @{ name = "kitchen"; setting = "KITCHEN_PYTHON"; envname = "kitchen"; port = 8302 },
    @{ name = "quiz";    setting = "QUIZ_PYTHON";    envname = "quiz";    port = 8303 },
    @{ name = "gateway"; setting = "GATEWAY_PYTHON"; envname = "gateway"; port = 8300 }
)
New-Item -ItemType Directory -Force "$Root\data\logs" | Out-Null
$pids = @()
foreach ($s in $services) {
    if (Get-NetTCPConnection -LocalPort $s.port -State Listen -ErrorAction SilentlyContinue) {
        Write-Host "Port $($s.port) is already in use; is $($s.name) already running? Skipping."; continue
    }
    $py = Find-Python $s.envname $s.setting
    $log = "$Root\data\logs\$($s.name).log"
    $p = Start-Process -FilePath $py -ArgumentList "-X", "utf8", "$Root\$($s.name)\main.py" -WorkingDirectory $Root `
        -RedirectStandardOutput $log -RedirectStandardError "$log.err" -WindowStyle Hidden -PassThru
    $pids += $p.Id
    Write-Host "Started $($s.name) (pid $($p.Id)) on 127.0.0.1:$($s.port)"
}

if (-not (Test-Path "$Root\frontend\node_modules")) {
    Write-Host "Installing frontend packages (first run)..."
    npm.cmd --prefix "$Root\frontend" ci
}
$web = Start-Process -FilePath "npm.cmd" -ArgumentList "--prefix", "$Root\frontend", "run", "dev" -WorkingDirectory $Root `
    -RedirectStandardOutput "$Root\data\logs\web.log" -RedirectStandardError "$Root\data\logs\web.log.err" -WindowStyle Hidden -PassThru
$pids += $web.Id
$pids | Set-Content "$Root\data\pids.txt"

Write-Host "Waiting for the page on http://localhost:3100 ..."
for ($i = 0; $i -lt 90; $i++) {
    try { Invoke-WebRequest -UseBasicParsing "http://127.0.0.1:3100/api/health" -TimeoutSec 2 | Out-Null; break } catch { Start-Sleep -Seconds 1 }
}
Write-Host "AI Arcade is running: http://localhost:3100   (stop with scripts\stop.ps1)"

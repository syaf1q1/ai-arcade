# One-time developer setup on Windows: four isolated Python 3.11 environments + the Nuxt packages.
# Uses conda when it is available (envs arcade_gateway, arcade_mystery, arcade_kitchen, arcade_quiz),
# otherwise a .venv inside each service folder made with the "py -3.11" launcher.
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root
$services = "gateway", "mystery", "kitchen", "quiz"
$hasConda = [bool](Get-Command conda -ErrorAction SilentlyContinue)
foreach ($s in $services) {
    if ($hasConda) {
        $envDir = Join-Path $env:USERPROFILE ".conda\envs\arcade_$s"
        if (-not (Test-Path $envDir)) { conda create -y -p $envDir python=3.11 }
        $py = "$envDir\python.exe"
    } else {
        if (-not (Test-Path "$Root\$s\.venv")) { py -3.11 -m venv "$Root\$s\.venv" }
        $py = "$Root\$s\.venv\Scripts\python.exe"
    }
    & $py -m pip install --upgrade pip
    & $py -m pip install -r "$Root\$s\requirements.txt"
    Write-Host "$s ready: $py   (put it in .env as $($s.ToUpper())_PYTHON=...)"
}
npm.cmd --prefix "$Root\frontend" ci
if (-not (Test-Path "$Root\.env")) {
    Copy-Item "$Root\.env.example" "$Root\.env"
    Write-Host "Created .env from .env.example. Fill in JWT_SECRET, INTERNAL_SECRET and LLM_PROVIDER (fake is free)."
}
Write-Host "Setup done. Next: scripts\start.ps1"

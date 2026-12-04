# Stop everything scripts\start.ps1 started (and anything still listening on the arcade ports).
$Root = Split-Path -Parent $PSScriptRoot
$pidFile = "$Root\data\pids.txt"
if (Test-Path $pidFile) {
    foreach ($id in Get-Content $pidFile) {
        # /T also stops the child processes (npm -> node)
        & taskkill.exe /PID $id /T /F 2>$null | Out-Null
    }
    Remove-Item $pidFile -Force
}
foreach ($port in 3100, 8300, 8301, 8302, 8303) {
    $c = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
    foreach ($conn in $c) { try { Stop-Process -Id $conn.OwningProcess -Force -Confirm:$false -ErrorAction Stop } catch {} }
}
Write-Host "AI Arcade stopped."

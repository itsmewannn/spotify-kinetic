# Spotify Kinetic Lyric Visualizer — Uninstaller
# Usage: irm https://raw.githubusercontent.com/itsmewannn/spotify-kinetic/main/uninstall.ps1 | iex

$ErrorActionPreference = "Stop"

$InstallDir = Join-Path $env:LOCALAPPDATA "SpotifyKinetic"
$ShortcutName = "Spotify Kinetic.lnk"

Write-Host ""
Write-Host "  ============================================================" -ForegroundColor DarkGray
Write-Host "   SPOTIFY KINETIC VISUALIZER UNINSTALLER" -ForegroundColor Red
Write-Host "  ============================================================" -ForegroundColor DarkGray
Write-Host ""

# 1. Stop running SpotifyKinetic processes cleanly
$procs = Get-CimInstance Win32_Process -ErrorAction SilentlyContinue | Where-Object {
    ($_.Name -match "^python(w)?(\d+(\.\d+)*)?\.exe$") -and
    ($_.CommandLine -like "*SpotifyKinetic*")
}
if ($procs) {
    Write-Host "[1/3] Stopping running Spotify Kinetic process(es)..." -ForegroundColor Cyan
    foreach ($p in $procs) {
        Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue
    }
    Start-Sleep -Milliseconds 700
} else {
    Write-Host "[1/3] No running Spotify Kinetic process found." -ForegroundColor DarkGray
}

# 2. Remove Desktop & Startup shortcuts
Write-Host "[2/3] Removing Desktop and Startup shortcuts..." -ForegroundColor Cyan
$shortcuts = @(
    (Join-Path ([Environment]::GetFolderPath("Desktop")) $ShortcutName),
    (Join-Path ([Environment]::GetFolderPath("Startup")) $ShortcutName)
)
foreach ($lnk in $shortcuts) {
    if (Test-Path $lnk) {
        Remove-Item $lnk -Force
        Write-Host "      Removed: $lnk" -ForegroundColor Green
    }
}

# 3. Remove installation directory
Write-Host "[3/3] Removing $InstallDir..." -ForegroundColor Cyan
if (Test-Path $InstallDir) {
    Remove-Item $InstallDir -Recurse -Force
    Write-Host "      Deleted $InstallDir" -ForegroundColor Green
} else {
    Write-Host "      Directory not found (already removed)." -ForegroundColor DarkGray
}

Write-Host ""
Write-Host "  Spotify Kinetic Lyric Visualizer has been uninstalled cleanly." -ForegroundColor Green
Write-Host ""

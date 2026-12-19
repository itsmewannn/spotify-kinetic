# Spotify Kinetic Lyric Visualizer — 1-Line Windows Installer
# Usage: irm https://raw.githubusercontent.com/itsmewannn/spotify-kinetic/main/install.ps1 | iex

$ErrorActionPreference = "Stop"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$RepoZipUrl = "https://github.com/itsmewannn/spotify-kinetic/archive/refs/heads/main.zip"
$InstallDir = Join-Path $env:LOCALAPPDATA "SpotifyKinetic"
$TempZip = Join-Path $env:TEMP "spotify-kinetic.zip"
$TempExtract = Join-Path $env:TEMP "spotify-kinetic-extract"
$ShortcutName = "Spotify Kinetic.lnk"

function Write-Banner {
    Write-Host ""
    Write-Host "  ============================================================" -ForegroundColor DarkGray
    Write-Host "   SPOTIFY KINETIC VISUALIZER INSTALLER" -ForegroundColor Yellow
    Write-Host "   23 Vibe-Locked Kinetic Modes | Dual-Screen | Zero API Key" -ForegroundColor Gray
    Write-Host "  ============================================================" -ForegroundColor DarkGray
    Write-Host ""
}

function Refresh-SessionPath {
    $machinePath = [Environment]::GetEnvironmentVariable("Path", "Machine")
    $userPath = [Environment]::GetEnvironmentVariable("Path", "User")
    $env:Path = ($machinePath, $userPath | Where-Object { $_ }) -join ";"
}

function Test-Python310Plus {
    param([string]$Command, [string[]]$PrefixArgs = @())
    try {
        $verOut = & $Command @PrefixArgs -c "import sys; print(f'{sys.version_info[0]}.{sys.version_info[1]}')" 2>$null
        if ($LASTEXITCODE -ne 0 -or -not $verOut) { return $null }
        $parts = ($verOut.Trim()).Split(".")
        $major = [int]$parts[0]
        $minor = [int]$parts[1]
        if ($major -gt 3 -or ($major -eq 3 -and $minor -ge 10)) {
            $exePath = & $Command @PrefixArgs -c "import sys; print(sys.executable)" 2>$null
            if ($LASTEXITCODE -eq 0 -and $exePath) {
                return $exePath.Trim()
            }
        }
    } catch {
        return $null
    }
    return $null
}

function Find-Python310Plus {
    $candidates = @(
        @{ Cmd = "py"; Args = @("-3") },
        @{ Cmd = "python"; Args = @() },
        @{ Cmd = "python3"; Args = @() }
    )
    foreach ($c in $candidates) {
        if (Get-Command $c.Cmd -ErrorAction SilentlyContinue) {
            $found = Test-Python310Plus -Command $c.Cmd -PrefixArgs $c.Args
            if ($found) { return $found }
        }
    }

    # Check common per-user Python installs in case PATH isn't refreshed yet
    $pyRoots = @(
        (Join-Path $env:LOCALAPPDATA "Programs\Python"),
        "C:\Program Files"
    )
    foreach ($root in $pyRoots) {
        if (Test-Path $root) {
            Get-ChildItem -Path $root -Directory -Filter "Python3*" -ErrorAction SilentlyContinue |
                Sort-Object Name -Descending |
                ForEach-Object {
                    $exe = Join-Path $_.FullName "python.exe"
                    if (Test-Path $exe) {
                        $found = Test-Python310Plus -Command $exe
                        if ($found) { return $found }
                    }
                }
        }
    }
    return $null
}

function Stop-ExistingVisualizer {
    $procs = Get-CimInstance Win32_Process -ErrorAction SilentlyContinue | Where-Object {
        ($_.Name -match "^python(w)?(\d+(\.\d+)*)?\.exe$") -and
        ($_.CommandLine -like "*SpotifyKinetic*")
    }
    if ($procs) {
        Write-Host "[1/5] Stopping running Spotify Kinetic instance..." -ForegroundColor Cyan
        foreach ($p in $procs) {
            Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue
        }
        Start-Sleep -Milliseconds 700
    }
}

Write-Banner

# Step 1: Ensure Python 3.10+
Write-Host "[1/5] Checking Python 3.10+..." -ForegroundColor Cyan
$pythonExe = Find-Python310Plus
if (-not $pythonExe) {
    if (-not (Get-Command winget -ErrorAction SilentlyContinue)) {
        throw "Python 3.10+ is not installed and winget was not found. Please install Python 3.11 from https://www.python.org/downloads/ and re-run this installer."
    }
    Write-Host "      Python 3.10+ not found. Installing Python 3.11 silently via winget..." -ForegroundColor Yellow
    winget install --id Python.Python.3.11 -e --silent --accept-package-agreements --accept-source-agreements
    Refresh-SessionPath
    Start-Sleep -Seconds 2
    $pythonExe = Find-Python310Plus
    if (-not $pythonExe) {
        throw "Python installation finished, but Python 3.10+ was not detected in PATH. Please open a new PowerShell window and re-run the installer."
    }
}
Write-Host "      Using Python: $pythonExe" -ForegroundColor Green

# Stop existing installed instance before overwriting files
Stop-ExistingVisualizer

# Step 2: Download and extract latest GitHub archive
Write-Host "[2/5] Downloading Spotify Kinetic from GitHub..." -ForegroundColor Cyan
if (Test-Path $TempZip) { Remove-Item $TempZip -Force }
if (Test-Path $TempExtract) { Remove-Item $TempExtract -Recurse -Force }
Invoke-WebRequest -Uri $RepoZipUrl -OutFile $TempZip -UseBasicParsing
Expand-Archive -Path $TempZip -DestinationPath $TempExtract -Force

$extractedRoot = Get-ChildItem -Path $TempExtract -Directory | Select-Object -First 1
if (-not $extractedRoot) {
    throw "Downloaded archive appears empty."
}

New-Item -ItemType Directory -Path $InstallDir -Force | Out-Null
Get-ChildItem -Path $extractedRoot.FullName -Force | ForEach-Object {
    $dest = Join-Path $InstallDir $_.Name
    if (Test-Path $dest) {
        if ($_.Name -ne ".venv") {
            Remove-Item $dest -Recurse -Force
        }
    }
    if ($_.Name -ne ".venv") {
        Copy-Item -Path $_.FullName -Destination $dest -Recurse -Force
    }
}
Remove-Item $TempZip -Force -ErrorAction SilentlyContinue
Remove-Item $TempExtract -Recurse -Force -ErrorAction SilentlyContinue
Write-Host "      Installed files to $InstallDir" -ForegroundColor Green

# Step 3: Create virtual environment & install dependencies
Write-Host "[3/5] Setting up virtual environment and dependencies..." -ForegroundColor Cyan
$venvDir = Join-Path $InstallDir ".venv"
$venvPip = Join-Path $venvDir "Scripts\pip.exe"
if (-not (Test-Path $venvPip)) {
    & $pythonExe -m venv $venvDir
    if ($LASTEXITCODE -ne 0) {
        throw "Failed to create Python virtual environment."
    }
}
& $venvPip install --disable-pip-version-check --quiet -r (Join-Path $InstallDir "requirements.txt")
if ($LASTEXITCODE -ne 0) {
    throw "Failed to install Python dependencies from requirements.txt."
}
Write-Host "      Dependencies installed." -ForegroundColor Green

# Step 4: Create Desktop & Windows Startup shortcuts
Write-Host "[4/5] Creating Desktop and Startup shortcuts..." -ForegroundColor Cyan
$vbsPath = Join-Path $InstallDir "launch_silent.vbs"
$wshShell = New-Object -ComObject WScript.Shell
$shortcutTargets = @(
    (Join-Path ([Environment]::GetFolderPath("Desktop")) $ShortcutName),
    (Join-Path ([Environment]::GetFolderPath("Startup")) $ShortcutName)
)
foreach ($lnkPath in $shortcutTargets) {
    $shortcut = $wshShell.CreateShortcut($lnkPath)
    $shortcut.TargetPath = "wscript.exe"
    $shortcut.Arguments = "`"$vbsPath`""
    $shortcut.WorkingDirectory = $InstallDir
    $shortcut.Description = "Spotify Kinetic Lyric Visualizer (Ctrl+Shift+L)"
    $shortcut.Save()
}
Write-Host "      Shortcuts created (Desktop + shell:startup)." -ForegroundColor Green

# Step 5: Launch silently
Write-Host "[5/5] Launching Spotify Kinetic in the System Tray..." -ForegroundColor Cyan
Start-Process -FilePath "wscript.exe" -ArgumentList "`"$vbsPath`"" -WorkingDirectory $InstallDir

Write-Host ""
Write-Host "  ============================================================" -ForegroundColor DarkGray
Write-Host "   INSTALL COMPLETE!" -ForegroundColor Green
Write-Host "   Location : $InstallDir" -ForegroundColor Gray
Write-Host "   Hotkey   : Ctrl + Shift + L  (Toggle Show/Hide anytime)" -ForegroundColor Yellow
Write-Host "   Dismiss  : Esc  (Hides until pause/resume or next track)" -ForegroundColor Gray
Write-Host ""
Write-Host "   Press PLAY on Spotify Desktop to trigger the visualizer!" -ForegroundColor White
Write-Host ""
Write-Host "   Uninstall anytime:" -ForegroundColor DarkGray
Write-Host "   irm https://raw.githubusercontent.com/itsmewannn/spotify-kinetic/main/uninstall.ps1 | iex" -ForegroundColor DarkGray
Write-Host "  ============================================================" -ForegroundColor DarkGray
Write-Host ""

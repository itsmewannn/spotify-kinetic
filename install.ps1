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
        # Skip uninitialized 0-byte Microsoft Store App Execution Alias stubs
        $cmdInfo = Get-Command $Command -ErrorAction SilentlyContinue
        if ($cmdInfo -and $cmdInfo.Source -like "*\Microsoft\WindowsApps\python*.exe") {
            $item = Get-Item -LiteralPath $cmdInfo.Source -ErrorAction SilentlyContinue
            if (-not $item -or $item.Length -eq 0) {
                return $null
            }
        }
        $prevEap = $ErrorActionPreference
        $ErrorActionPreference = "Continue"
        $verOut = & $Command @PrefixArgs -c "import sys; print(f'{sys.version_info[0]}.{sys.version_info[1]}')" 2>$null
        $verExit = $LASTEXITCODE
        $ErrorActionPreference = $prevEap
        if ($verExit -ne 0 -or -not $verOut) { return $null }
        $verLine = ($verOut | Select-Object -First 1).ToString().Trim()
        $parts = $verLine.Split(".")
        if ($parts.Count -lt 2) { return $null }
        $major = [int]$parts[0]
        $minor = [int]$parts[1]
        if ($major -gt 3 -or ($major -eq 3 -and $minor -ge 10)) {
            $prevEap = $ErrorActionPreference
            $ErrorActionPreference = "Continue"
            $exePath = & $Command @PrefixArgs -c "import sys; print(sys.executable)" 2>$null
            $exeExit = $LASTEXITCODE
            $ErrorActionPreference = $prevEap
            if ($exeExit -eq 0 -and $exePath) {
                $cleanExe = ($exePath | Select-Object -First 1).ToString().Trim()
                if ($cleanExe -and (Test-Path -LiteralPath $cleanExe)) {
                    return $cleanExe
                }
            }
        }
    } catch {
        return $null
    }
    return $null
}

function Find-Python310Plus {
    # 1. Prefer Python launcher (py -3) first
    if (Get-Command "py" -ErrorAction SilentlyContinue) {
        $found = Test-Python310Plus -Command "py" -PrefixArgs @("-3")
        if ($found) { return [string]$found }
    }

    # 2. Check standard real Python install folders (avoiding Store stub traps)
    $pyRoots = @(
        (Join-Path $env:LOCALAPPDATA "Programs\Python"),
        "C:\Program Files",
        "C:\Program Files (x86)"
    )
    foreach ($root in $pyRoots) {
        if (Test-Path $root) {
            $dirs = Get-ChildItem -Path $root -Directory -Filter "Python3*" -ErrorAction SilentlyContinue |
                Sort-Object Name -Descending
            foreach ($dir in $dirs) {
                $exe = Join-Path $dir.FullName "python.exe"
                if (Test-Path -LiteralPath $exe) {
                    $found = Test-Python310Plus -Command $exe
                    if ($found) { return [string]$found }
                }
            }
        }
    }

    # 3. Fall back to PATH candidates (python, python3)
    foreach ($cmd in @("python", "python3")) {
        if (Get-Command $cmd -ErrorAction SilentlyContinue) {
            $found = Test-Python310Plus -Command $cmd
            if ($found) { return [string]$found }
        }
    }
    return $null
}

function Test-EdgeWebView2 {
    $guid = "{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}"
    $paths = @(
        "HKLM:\SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\$guid",
        "HKLM:\SOFTWARE\Microsoft\EdgeUpdate\Clients\$guid",
        "HKCU:\SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\$guid",
        "HKCU:\SOFTWARE\Microsoft\EdgeUpdate\Clients\$guid"
    )
    foreach ($p in $paths) {
        if (Test-Path $p) {
            $pv = (Get-ItemProperty -Path $p -Name "pv" -ErrorAction SilentlyContinue).pv
            if ($pv -and $pv.ToString().Trim() -and $pv.ToString().Trim() -ne "0.0.0.0") {
                return $true
            }
        }
    }
    return $false
}

function Stop-ExistingVisualizer {
    $procs = Get-CimInstance Win32_Process -ErrorAction SilentlyContinue | Where-Object {
        ($_.Name -match "^python(w)?(\d+(\.\d+)*)?\.exe$") -and
        (($_.CommandLine -like "*SpotifyKinetic*") -or ($_.CommandLine -like "*kinetic-lyric-visualizer*"))
    }
    if ($procs) {
        Write-Host "[1/6] Stopping running Spotify Kinetic instance..." -ForegroundColor Cyan
        foreach ($p in $procs) {
            Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue
        }
        Start-Sleep -Milliseconds 700
    }
}

Write-Banner

# Step 1: Ensure Python 3.10+
Write-Host "[1/6] Checking Python 3.10+..." -ForegroundColor Cyan
$pythonExe = Find-Python310Plus
if (-not $pythonExe) {
    if (-not (Get-Command winget -ErrorAction SilentlyContinue)) {
        throw "Python 3.10+ is not installed and winget was not found. Please install Python 3.11 from https://www.python.org/downloads/ and re-run this installer."
    }
    Write-Host "      Python 3.10+ not found. Installing Python 3.11 silently via winget..." -ForegroundColor Yellow
    $prevEap = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    winget install --id Python.Python.3.11 -e --silent --accept-package-agreements --accept-source-agreements
    $ErrorActionPreference = $prevEap
    Refresh-SessionPath
    Start-Sleep -Seconds 2
    $pythonExe = Find-Python310Plus
    if (-not $pythonExe) {
        throw "Python installation finished, but Python 3.10+ was not detected in PATH. Please open a new PowerShell window and re-run the installer."
    }
}
Write-Host "      Using Python: $pythonExe" -ForegroundColor Green

# Step 2: Check Edge WebView2 Runtime (required for native frameless window on Windows 10)
Write-Host "[2/6] Checking Microsoft Edge WebView2 Runtime..." -ForegroundColor Cyan
if (Test-EdgeWebView2) {
    Write-Host "      Edge WebView2 Runtime is installed." -ForegroundColor Green
} else {
    if (Get-Command winget -ErrorAction SilentlyContinue) {
        Write-Host "      Installing Edge WebView2 Runtime via winget..." -ForegroundColor Yellow
        $prevEap = $ErrorActionPreference
        $ErrorActionPreference = "Continue"
        winget install --id Microsoft.EdgeWebView2Runtime -e --silent --accept-package-agreements --accept-source-agreements
        $wvExit = $LASTEXITCODE
        $ErrorActionPreference = $prevEap
        if ($wvExit -eq 0 -or (Test-EdgeWebView2)) {
            Write-Host "      Edge WebView2 Runtime ready." -ForegroundColor Green
        } else {
            Write-Host "      Note: Could not auto-install WebView2. Built-in browser fallback (--browser) will be used." -ForegroundColor Yellow
        }
    } else {
        Write-Host "      Note: WebView2 not found (winget unavailable). Built-in browser fallback (--browser) will be used." -ForegroundColor Yellow
    }
}

# Stop existing installed instance before overwriting files
Stop-ExistingVisualizer

# Step 3: Download and extract latest GitHub archive
Write-Host "[3/6] Downloading Spotify Kinetic from GitHub..." -ForegroundColor Cyan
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

# Step 4: Create virtual environment & install dependencies
Write-Host "[4/6] Setting up virtual environment and dependencies..." -ForegroundColor Cyan
$venvDir = Join-Path $InstallDir ".venv"
$venvPython = Join-Path $venvDir "Scripts\python.exe"
if (-not (Test-Path $venvPython)) {
    & $pythonExe -m venv $venvDir
    if ($LASTEXITCODE -ne 0) {
        throw "Failed to create Python virtual environment."
    }
}
$prevEap = $ErrorActionPreference
$ErrorActionPreference = "Continue"
& $venvPython -m pip install --disable-pip-version-check --progress-bar off -r (Join-Path $InstallDir "requirements.txt")
$pipExit = $LASTEXITCODE
$ErrorActionPreference = $prevEap
if ($pipExit -ne 0) {
    throw "Failed to install Python dependencies from requirements.txt (exit code $pipExit)."
}
Write-Host "      Dependencies installed." -ForegroundColor Green

# Step 5: Create Desktop & Windows Startup shortcuts
Write-Host "[5/6] Creating Desktop and Startup shortcuts..." -ForegroundColor Cyan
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

# Step 6: Launch silently
Write-Host "[6/6] Launching Spotify Kinetic in the System Tray..." -ForegroundColor Cyan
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

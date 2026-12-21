@echo off
title Kinetic Typography Lyric Visualizer
cd /d "%~dp0"

if not exist ".venv\Scripts\python.exe" (
    set "PY_CMD="
    py -3 -c "import sys; raise SystemExit(0 if sys.version_info >= (3, 10) else 1)" >nul 2>&1
    if not errorlevel 1 set "PY_CMD=py -3"

    if not defined PY_CMD (
        python -c "import sys; raise SystemExit(0 if sys.version_info >= (3, 10) else 1)" >nul 2>&1
        if not errorlevel 1 set "PY_CMD=python"
    )

    if not defined PY_CMD (
        echo [Error] Python 3.10+ tidak ditemukan.
        echo Install Python 3.11+ dari https://www.python.org/downloads/
        echo Pastikan centang "Add Python to PATH" saat instalasi.
        pause
        exit /b 1
    )

    echo [Setup] Creating virtual environment using %PY_CMD%...
    %PY_CMD% -m venv .venv
    if errorlevel 1 (
        echo [Error] Gagal membuat virtual environment.
        pause
        exit /b 1
    )

    echo [Setup] Installing dependencies...
    ".venv\Scripts\python.exe" -m pip install --disable-pip-version-check --progress-bar off -r requirements.txt
    if errorlevel 1 (
        echo [Error] Gagal menginstall dependencies dari requirements.txt.
        pause
        exit /b 1
    )
)

if not "%~1"=="" (
    ".venv\Scripts\python.exe" main.py %*
    exit /b %errorlevel%
)

echo Launching Kinetic Lyric Visualizer in the system tray...
wscript.exe "%~dp0launch_silent.vbs"
exit /b 0

@echo off
title Kinetic Typography Lyric Visualizer
cd /d "%~dp0"

if not exist ".venv\Scripts\python.exe" (
    echo [Setup] Creating virtual environment...
    python -m venv .venv
    if errorlevel 1 (
        echo Failed to create virtual environment. Ensure Python 3.10+ is installed.
        pause
        exit /b 1
    )
    echo [Setup] Installing dependencies...
    ".venv\Scripts\pip.exe" install -r requirements.txt
    if errorlevel 1 (
        echo Failed to install dependencies.
        pause
        exit /b 1
    )
)

echo Launching Kinetic Lyric Visualizer in the system tray...
wscript.exe "%~dp0launch_silent.vbs"
exit /b 0

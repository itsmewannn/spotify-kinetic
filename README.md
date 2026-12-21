# Spotify Kinetic Lyric Visualizer

A production-grade, dual-screen **Kinetic Typography Lyric Visualizer** for Windows that automatically syncs with **Spotify Desktop** via Windows System Media Transport Controls (SMTC) and [LRCLIB](https://lrclib.net/) — **no Spotify Developer API key required**.

Built as a silent native desktop app (Edge WebView2 + System Tray) with a **Vibe-Locked Choreography Director**, **23 kinetic editorial modes**, and a **60fps procedural Canvas 2D visual asset layer**.

---

## Installation (Windows 10/11)

### Option A: 1-Line PowerShell Install (Recommended)

Open **PowerShell** (not CMD) and run:

```powershell
irm https://raw.githubusercontent.com/itsmewannn/spotify-kinetic/main/install.ps1 | iex
```

The installer will automatically:
1. Check for Python 3.10+ (and silently install Python 3.11 via `winget` if missing).
2. Check for Microsoft Edge WebView2 Runtime (auto-installs via `winget` if missing on Windows 10, with automatic browser fallback).
3. Download the latest release into `%LOCALAPPDATA%\SpotifyKinetic` (no `git` required).
4. Create an isolated `.venv` and install all dependencies.
5. Add a **Desktop** shortcut and a **Windows Startup** shortcut (`shell:startup`).
6. Launch the visualizer invisibly in your Windows System Tray.

### Option B: Manual `git clone` Install (PowerShell / CMD)

```bat
git clone https://github.com/itsmewannn/spotify-kinetic.git
cd spotify-kinetic
start.bat
```

### Run Using a Specific Spotify Link (`--url` / Interactive Paste)

If you want to preview a specific Spotify track directly (no Spotify Desktop required):

```powershell
# CLI flag (recommended — ALWAYS wrap URLs with quotes because of "&")
.\.venv\Scripts\python.exe main.py --url "https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT"

# Safe interactive terminal paste prompt (Ctrl+V / Shift+Insert / right-click)
.\.venv\Scripts\python.exe main.py --interactive

# Check Python, packages, Edge WebView2, and LRCLIB connectivity
.\.venv\Scripts\python.exe main.py --check

# Force default browser mode instead of Edge WebView2
.\.venv\Scripts\python.exe main.py --browser
```

### Uninstall

```powershell
irm https://raw.githubusercontent.com/itsmewannn/spotify-kinetic/main/uninstall.ps1 | iex
```

---

## Features

- **Zero API Key Required:** Reads the currently playing Spotify Desktop session directly from Windows SMTC (`winrt-Windows.Media.Control`) while explicitly filtering out browser tabs.
- **Auto-Popup & Smart Dismiss:** Automatically shows frameless fullscreen window(s) when Spotify starts playing. Press `Esc` (or click `× ESC`) to dismiss back to the tray — it stays hidden until you pause/resume, skip to a new track, or trigger it manually.
- **Global Hotkey (`Ctrl + Shift + L`):** Instantly toggle Show/Hide from any app.
- **Automatic Dual-Screen Choreography:** Auto-detects 2+ connected monitors via `pywebview` and places complementary primary (`?screen=main`) and secondary (`?screen=secondary`) layouts across both displays.
- **Vibe-Locked Choreography Director (23 Modes):** Analyzes full-song sentiment + median **Words Per Second (WPS)** to lock every song into one of 3 cohesive aesthetic profiles:
  - **`HYPE / KINETIC`:** Acid Color-Block, Brutalist Red/Black Poster, Speed-Line Slant, Kinetic Grid, Marquee Stack, Rapid Strobe Word-Stack, Split-Screen Duotone Clash, 3D Tactile Keycap, Swiss Crosshair Radar, Perspective Tunnel, Elastic Stretch, RSVP Flash, Ink Stamp.
  - **`SAD / CINEMATIC`:** Cinema Letterbox (`2.39:1`), Macro Art Book Page (DoF blur + translucent highlighter), Liquid Kinetic Wave, Orbital Ring, *The Kinetic Times* Broadsheet, Thermal Receipt, A24 Title Card.
  - **`CHILL / LATE-NIGHT`:** Cinema Letterbox, Art Book Page, Split-Flap Airport Board, Orbital Ring, 3D Keycap, Thermal Receipt, Swiss Crosshair Radar, Liquid Wave, Slit-Scan Louver, Code Redact Terminal.
- **7 Procedural 60fps Canvas 2D Assets:** Dynamically reacts to lyric keywords without clip-art or lag:
  - `fire` (embers & heat shimmer) · `drive` (perspective highway + wireframe cruising car) · `rain` (diagonal streaks & ripples) · `heart` (ECG heartbeat waveform) · `time` (minimalist Swiss clock hands) · `sky` (constellations & vector shooting stars) · `money` (3D-tumbling geometric slips).
- **Sleek Auto-Hiding Pill Bar:** Move the mouse to reveal **Prev / Play-Pause / Next** SMTC controls, the live **Vibe badge**, **Demo Mode**, and **Close (`Esc`)**; hides after 2.5s of inactivity.
- **Smooth 60fps Sync:** `requestAnimationFrame` + `performance.now()` interpolation snaps only if drift exceeds `350ms`.

---

## Controls & Shortcuts

| Shortcut / Action | Behavior |
| --- | --- |
| `Ctrl + Shift + L` | Global Show/Hide toggle (works from any app) |
| `Esc` / `× ESC` | Dismiss visualizer back to System Tray |
| `Space` | Play / Pause (Spotify or Demo Mode) |
| `←` / `→` | Previous / Next track (or step scenes in Demo Mode) |
| `D` | Toggle Demo Mode (showcases all scenes & Canvas FX) |
| Tray Icon | Right-click for Show, Hide, Toggle Auto-Popup, Demo Mode, Quit |

---

## Requirements

- Windows 10 or Windows 11 (Edge WebView2 Runtime — built into Windows 11)
- [Spotify Desktop](https://www.spotify.com/download/windows/)
- Python 3.10+ (automatically installed via `winget` if missing)

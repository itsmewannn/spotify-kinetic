"""Kinetic Lyric Visualizer — Portable CLI & Terminal-Safe Entry Point.

Uses only Python stdlib at top level so `--check` and `--help` work even before
installing dependencies from requirements.txt.
"""
from __future__ import annotations

import argparse
import asyncio
import ctypes
import importlib.util
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

try:
    import winreg
except ImportError:
    winreg = None  # type: ignore[assignment]

ROOT_DIR = Path(__file__).resolve().parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

WEBVIEW2_CLIENT_GUID = "{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}"
_REQUIRED_MODULES: list[tuple[str, str]] = [
    ("fastapi", "fastapi"),
    ("uvicorn", "uvicorn[standard]"),
    ("httpx", "httpx"),
    ("webview", "pywebview"),
    ("pystray", "pystray"),
    ("PIL", "pillow"),
    ("winrt.windows.media.control", "winrt-Windows.Media.Control"),
]

# Pure-stdlib sanitizer/validator fallback (used if httpx isn't installed yet)
_STDLIB_INVISIBLE_RE = re.compile(r"[\u200b\u200c\u200d\ufeff\u2060\u00a0]")
_STDLIB_EXTRACT_RE = re.compile(
    r"(https?://(?:open\.spotify\.com|spotify\.link|spoti\.fi)/\S+|spotify:track:[A-Za-z0-9]+)",
    re.IGNORECASE,
)


def _configure_windows_console() -> None:
    """Ensure UTF-8 output and normal line-buffered paste support in Windows terminals."""
    for stream in (sys.stdout, sys.stderr):
        if stream is not None and hasattr(stream, "reconfigure"):
            try:
                stream.reconfigure(encoding="utf-8", errors="replace")
            except Exception:
                pass

    if sys.platform != "win32":
        return

    # Explicitly keep normal line-buffered input + QuickEdit ON so Ctrl+V,
    # Shift+Insert, and right-click paste work reliably in CMD / PowerShell / WT.
    STD_INPUT_HANDLE = -10
    ENABLE_PROCESSED_INPUT = 0x0001
    ENABLE_LINE_INPUT = 0x0002
    ENABLE_ECHO_INPUT = 0x0004
    ENABLE_QUICK_EDIT_MODE = 0x0040
    ENABLE_EXTENDED_FLAGS = 0x0080

    try:
        if sys.stdin is not None and sys.stdin.isatty():
            kernel32 = ctypes.windll.kernel32
            handle = kernel32.GetStdHandle(STD_INPUT_HANDLE)
            mode = ctypes.c_uint32()
            if handle and kernel32.GetConsoleMode(handle, ctypes.byref(mode)):
                desired = (
                    mode.value
                    | ENABLE_PROCESSED_INPUT
                    | ENABLE_LINE_INPUT
                    | ENABLE_ECHO_INPUT
                    | ENABLE_QUICK_EDIT_MODE
                    | ENABLE_EXTENDED_FLAGS
                )
                kernel32.SetConsoleMode(handle, desired)
    except Exception:
        pass


def _is_webview2_installed() -> bool:
    if winreg is None:
        return False
    subkeys = (
        rf"SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{WEBVIEW2_CLIENT_GUID}",
        rf"SOFTWARE\Microsoft\EdgeUpdate\Clients\{WEBVIEW2_CLIENT_GUID}",
    )
    for hive in (winreg.HKEY_LOCAL_MACHINE, winreg.HKEY_CURRENT_USER):
        for subkey in subkeys:
            try:
                with winreg.OpenKey(hive, subkey) as key:
                    val, _ = winreg.QueryValueEx(key, "pv")
                    if val and str(val).strip() and str(val).strip() != "0.0.0.0":
                        return True
            except OSError:
                continue
    return False


def _sanitize_url_fallback(raw: str) -> str:
    text = _STDLIB_INVISIBLE_RE.sub("", str(raw or ""))
    text = text.replace("\r", " ").replace("\n", " ").replace("\t", " ").strip()
    for _ in range(3):
        if len(text) >= 2 and (
            (text[0] == '"' and text[-1] == '"')
            or (text[0] == "'" and text[-1] == "'")
            or (text[0] == "<" and text[-1] == ">")
        ):
            text = text[1:-1].strip()
        else:
            break
    m = _STDLIB_EXTRACT_RE.search(text)
    if m:
        return m.group(1).strip().rstrip(".,;)>]\"'")
    return text


def _get_missing_modules() -> list[tuple[str, str]]:
    missing: list[tuple[str, str]] = []
    for mod_name, pkg_name in _REQUIRED_MODULES:
        if sys.platform != "win32" and mod_name.startswith("winrt"):
            continue
        try:
            spec = importlib.util.find_spec(mod_name)
        except ModuleNotFoundError:
            spec = None
        if spec is None:
            missing.append((mod_name, pkg_name))
    return missing


def run_dependency_check() -> int:
    print("=" * 60)
    print("  KINETIC LYRIC VISUALIZER — ENVIRONMENT CHECK")
    print("=" * 60)
    ok = True

    py_ver = f"{sys.version_info[0]}.{sys.version_info[1]}.{sys.version_info[2]}"
    if sys.version_info >= (3, 10):
        print(f"  [OK]   Python        : {py_ver} ({sys.executable})")
    else:
        print(f"  [FAIL] Python        : {py_ver} (butuh Python 3.10+)")
        print("         Install Python 3.11+ dari https://www.python.org/downloads/")
        ok = False

    missing = _get_missing_modules()
    if not missing:
        print("  [OK]   Dependencies  : Semua paket Python sudah terinstall.")
    else:
        print("  [FAIL] Dependencies  : Paket belum lengkap:")
        for mod_name, pkg_name in missing:
            print(f"         - {mod_name} (pip: {pkg_name})")
        print('         Jalankan: pip install -r requirements.txt')
        ok = False

    if sys.platform == "win32":
        if _is_webview2_installed():
            print("  [OK]   Edge WebView2 : Terinstall (mode fullscreen native siap).")
        else:
            print("  [WARN] Edge WebView2 : Tidak terdeteksi (mode browser fallback tersedia).")
            print("         Opsional install: winget install --id Microsoft.EdgeWebView2Runtime")
    else:
        print("  [WARN] Platform      : Bukan Windows — fitur SMTC & WebView2 terbatas.")

    try:
        req = urllib.request.Request(
            "https://lrclib.net/api/get?track_name=test&artist_name=test",
            headers={"User-Agent": "KineticLyricVisualizer/1.0"},
        )
        with urllib.request.urlopen(req, timeout=3.0) as resp:
            _ = resp.status
        print("  [OK]   LRCLIB API    : Terjangkau (lirik sinkron siap).")
    except urllib.error.HTTPError:
        # 404 still proves network reachability
        print("  [OK]   LRCLIB API    : Terjangkau (lirik sinkron siap).")
    except Exception as exc:
        print(f"  [WARN] LRCLIB API    : Tidak terjangkau ({exc}). Cek koneksi internet.")

    print("  [INFO] Spotify       : Jalankan Spotify Desktop untuk auto-sync live,")
    print('                         atau pakai --url "https://open.spotify.com/track/..."')
    print("=" * 60)
    return 0 if ok else 1


def _validate_url_input(raw: str) -> tuple[bool, str]:
    """Validate URL locally before resolving over network."""
    try:
        from backend.spotify_url import SpotifyUrlError, parse_spotify_track_url, sanitize_pasted_url
    except ImportError:
        cleaned = _sanitize_url_fallback(raw)
        if not cleaned:
            return False, "Link kosong."
        return True, cleaned

    try:
        cleaned = sanitize_pasted_url(raw)
        parse_spotify_track_url(cleaned)
        return True, cleaned
    except SpotifyUrlError as exc:
        return False, str(exc)


def prompt_spotify_url_interactive() -> str | None:
    """Safe line-buffered interactive terminal prompt for pasting a Spotify link."""
    print("")
    print("  Paste link lagu Spotify (tekan Ctrl+V / Shift+Insert / Klik Kanan -> Enter)")
    print("  Contoh: https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT")
    print("  Ketik 'q' lalu Enter untuk batal.")
    print("")

    while True:
        try:
            raw = input("  Paste link Spotify di sini > ")
        except EOFError:
            print("")
            return None
        except KeyboardInterrupt:
            print("\n  Dibatalkan.")
            return None

        cleaned_raw = _sanitize_url_fallback(raw)
        if cleaned_raw.lower() in {"q", "quit", "exit"}:
            return None

        valid, msg_or_url = _validate_url_input(raw)
        if valid:
            return msg_or_url

        print(f"  [Error] {msg_or_url}")
        print("  Coba paste lagi (atau jalankan dengan argumen --url \"...\").")


def _validate_and_print_url(raw_url: str) -> int:
    try:
        from backend.spotify_url import SpotifyUrlError, resolve_spotify_track_url
    except ImportError as exc:
        print(f"[Error] Paket httpx belum terinstall ({exc}). Jalankan: pip install -r requirements.txt")
        return 1

    try:
        info = asyncio.run(resolve_spotify_track_url(raw_url))
    except SpotifyUrlError as exc:
        print(f"[Error] {exc}")
        return 1

    print(f"[OK] Track   : {info.get('title', '')}")
    print(f"[OK] Artist  : {info.get('artist', '') or '(tidak terdeteksi)'}")
    print(f"[OK] URL     : {info.get('canonical_url', '')}")
    print(f"[OK] TrackID : {info.get('spotify_id', '')}")
    return 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="main.py",
        description="Kinetic Lyric Visualizer — Auto-sync Spotify Desktop atau lewat link track Spotify.",
    )
    parser.add_argument(
        "--url",
        type=str,
        default=None,
        help='Link lagu Spotify (WAJIB pakai tanda kutip jika ada "&"): --url "https://open.spotify.com/track/..."',
    )
    parser.add_argument(
        "-i",
        "--interactive",
        action="store_true",
        help="Tampilkan prompt terminal aman untuk paste link lagu Spotify (Ctrl+V / klik kanan).",
    )
    parser.add_argument(
        "--validate-only",
        action="store_true",
        help="Validasi & ambil metadata lagu dari --url / --interactive tanpa membuka GUI.",
    )
    parser.add_argument(
        "--check",
        action="store_true",
        help="Cek versi Python, paket dependency, Edge WebView2, dan koneksi LRCLIB.",
    )
    parser.add_argument("--show", action="store_true", help="Langsung tampilkan window visualizer saat start.")
    parser.add_argument("--demo", action="store_true", help="Jalankan langsung dalam Demo Mode.")
    parser.add_argument(
        "--browser",
        action="store_true",
        help="Buka di browser default (fallback jika WebView2 tidak tersedia).",
    )
    parser.add_argument(
        "--port",
        type=int,
        default=8000,
        help="Port server lokal (default: 8000, otomatis pindah jika sibuk).",
    )
    return parser


def main(argv: list[str] | None = None) -> int:
    _configure_windows_console()
    parser = build_parser()
    args, unknown = parser.parse_known_args(argv)

    # Helpful notice if user forgot quotes around a URL with '&' in CMD/PowerShell
    if unknown:
        joined_unknown = " ".join(unknown)
        if args.url and ("=" in joined_unknown or "http" in joined_unknown or "&" in joined_unknown):
            print(
                "[Warning] Ada argumen tambahan terdeteksi (kemungkinan link tidak diapit tanda kutip)."
            )
            print('          Gunakan: python main.py --url "https://open.spotify.com/track/..."')
        else:
            parser.error(f"Argumen tidak dikenal: {joined_unknown}")

    if args.check:
        return run_dependency_check()

    target_url: str | None = None
    if args.url is not None:
        valid, msg_or_url = _validate_url_input(args.url)
        if not valid:
            print(f"[Error] {msg_or_url}")
            return 1
        target_url = msg_or_url
    elif args.interactive:
        target_url = prompt_spotify_url_interactive()
        if not target_url:
            print("Tidak ada link yang dimasukkan. Keluar.")
            return 1

    if args.validate_only:
        if not target_url:
            print('[Error] Sertakan --url "..." atau --interactive bersama --validate-only.')
            return 1
        return _validate_and_print_url(target_url)

    missing = _get_missing_modules()
    if missing:
        print("[Error] Ada dependency yang belum terinstall:")
        for mod_name, pkg_name in missing:
            print(f"        - {mod_name} (pip: {pkg_name})")
        print("        Jalankan dulu: pip install -r requirements.txt")
        print("        Atau jalankan: python main.py --check")
        return 1

    import desktop_app

    forward_args: list[str] = ["--port", str(args.port)]
    if args.show:
        forward_args.append("--show")
    if args.demo:
        forward_args.append("--demo")
    if args.browser:
        forward_args.append("--browser")
    if target_url:
        forward_args.extend(["--url", target_url])

    desktop_app.main(forward_args)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

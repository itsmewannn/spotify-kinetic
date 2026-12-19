from __future__ import annotations

import argparse
import asyncio
import ctypes
from ctypes import wintypes
import logging
import sys
import threading
import time
from pathlib import Path
from typing import Any

import httpx
import pystray
import uvicorn
import webview
from PIL import Image, ImageDraw

from backend.main import app, controller

ROOT_DIR = Path(__file__).resolve().parent
LOG_FILE = ROOT_DIR / "desktop_app.log"
HOST = "127.0.0.1"
PORT = 8000
BASE_URL = f"http://{HOST}:{PORT}"
MUTEX_NAME = "Local\\KineticLyricVisualizerMutex"

# Win32 constants
SW_SHOW = 5
SW_RESTORE = 9
HWND_TOPMOST = -1
HWND_NOTOPMOST = -2
SWP_NOSIZE = 0x0001
SWP_NOMOVE = 0x0002
SWP_NOACTIVATE = 0x0010
SWP_SHOWWINDOW = 0x0040

MOD_CONTROL = 0x0002
MOD_SHIFT = 0x0004
MOD_NOREPEAT = 0x4000
VK_L = 0x4C
WM_HOTKEY = 0x0312
WM_QUIT = 0x0012
HOTKEY_ID = 1


def _configure_logging() -> None:
    if sys.stdout is None:
        sys.stdout = open(LOG_FILE, "a", encoding="utf-8", buffering=1)
    if sys.stderr is None:
        sys.stderr = open(LOG_FILE, "a", encoding="utf-8", buffering=1)
    logging.basicConfig(
        filename=str(LOG_FILE),
        filemode="w",
        level=logging.INFO,
        format="%(asctime)s [%(levelname)s] %(message)s",
        encoding="utf-8",
        force=True,
    )


def _acquire_single_instance_mutex() -> tuple[Any, bool]:
    kernel32 = ctypes.windll.kernel32
    handle = kernel32.CreateMutexW(None, False, MUTEX_NAME)
    already_running = kernel32.GetLastError() == 183  # ERROR_ALREADY_EXISTS
    return handle, already_running


def _notify_existing_instance_show() -> None:
    try:
        httpx.post(f"{BASE_URL}/api/window/show", timeout=1.2)
    except Exception:
        pass


def _resolve_hwnd(win: Any) -> int:
    try:
        native = getattr(win, "native", None)
        if native is not None and hasattr(native, "Handle"):
            hwnd = int(native.Handle.ToInt64())
            if hwnd:
                return hwnd
    except Exception:
        pass
    try:
        title = getattr(win, "title", None)
        if title:
            hwnd = ctypes.windll.user32.FindWindowW(None, str(title))
            if hwnd:
                return int(hwnd)
    except Exception:
        pass
    return 0


def _force_foreground(win: Any) -> bool:
    """Reliable Windows 11 foreground focus workaround via Win32 API."""
    user32 = ctypes.windll.user32
    kernel32 = ctypes.windll.kernel32
    hwnd = _resolve_hwnd(win)
    if not hwnd:
        return False

    try:
        if user32.IsIconic(hwnd):
            user32.ShowWindow(hwnd, SW_RESTORE)
        else:
            user32.ShowWindow(hwnd, SW_SHOW)

        user32.SetWindowPos(
            hwnd,
            wintypes.HWND(HWND_TOPMOST),
            0,
            0,
            0,
            0,
            SWP_NOMOVE | SWP_NOSIZE | SWP_SHOWWINDOW,
        )

        fg_hwnd = user32.GetForegroundWindow()
        fg_tid = user32.GetWindowThreadProcessId(fg_hwnd, None) if fg_hwnd else 0
        cur_tid = kernel32.GetCurrentThreadId()
        attached = False
        if fg_tid and fg_tid != cur_tid:
            attached = bool(user32.AttachThreadInput(fg_tid, cur_tid, True))
        try:
            user32.BringWindowToTop(hwnd)
            user32.SetForegroundWindow(hwnd)
        finally:
            if attached:
                user32.AttachThreadInput(fg_tid, cur_tid, False)

        def _drop_topmost() -> None:
            time.sleep(0.22)
            try:
                user32.SetWindowPos(
                    hwnd,
                    wintypes.HWND(HWND_NOTOPMOST),
                    0,
                    0,
                    0,
                    0,
                    SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE,
                )
            except Exception:
                pass

        threading.Thread(target=_drop_topmost, daemon=True).start()
        return True
    except Exception as exc:
        logging.warning("Win32 _force_foreground failed: %s", exc)
        return False


def build_tray_icon_image(size: int = 64) -> Image.Image:
    """Create a crisp Swiss Editorial tray icon (dark tile, red note, acid dot)."""
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    pad = 4
    draw.rounded_rectangle(
        [pad, pad, size - pad, size - pad],
        radius=14,
        fill=(10, 10, 10, 255),
        outline=(55, 55, 52, 255),
        width=2,
    )

    red = (255, 42, 42, 255)
    draw.polygon([(26, 17), (46, 12), (46, 19), (26, 24)], fill=red)
    draw.rectangle([26, 17, 31, 45], fill=red)
    draw.rectangle([41, 13, 46, 40], fill=red)
    draw.ellipse([16, 39, 31, 51], fill=red)
    draw.ellipse([31, 34, 46, 46], fill=red)
    draw.ellipse([44, 44, 54, 54], fill=(245, 255, 0, 255))
    return img


class JsApi:
    def __init__(self, manager: "DesktopAppManager") -> None:
        self._manager = manager

    def dismiss(self) -> bool:
        self._manager.dismiss()
        return True


class GlobalHotkeyThread(threading.Thread):
    """Registers native Win32 global hotkey Ctrl + Shift + L to toggle visualizer."""

    def __init__(self, manager: "DesktopAppManager") -> None:
        super().__init__(daemon=True, name="GlobalHotkeyThread")
        self._manager = manager
        self._thread_id: int = 0
        self._ready_event = threading.Event()

    def stop(self) -> None:
        if self._thread_id:
            try:
                ctypes.windll.user32.PostThreadMessageW(self._thread_id, WM_QUIT, 0, 0)
            except Exception:
                pass

    def run(self) -> None:
        user32 = ctypes.windll.user32
        kernel32 = ctypes.windll.kernel32
        self._thread_id = kernel32.GetCurrentThreadId()

        ok = user32.RegisterHotKey(
            None, HOTKEY_ID, MOD_CONTROL | MOD_SHIFT | MOD_NOREPEAT, VK_L
        )
        self._manager.hotkey_registered = bool(ok)
        self._ready_event.set()
        if ok:
            logging.info("Global hotkey Ctrl+Shift+L registered.")
        else:
            logging.warning(
                "Failed to register global hotkey Ctrl+Shift+L (err=%d). Another app may hold it.",
                kernel32.GetLastError(),
            )
            return

        msg = wintypes.MSG()
        try:
            while user32.GetMessageW(ctypes.byref(msg), None, 0, 0) != 0:
                if msg.message == WM_HOTKEY and msg.wParam == HOTKEY_ID:
                    logging.info("Global hotkey Ctrl+Shift+L pressed — toggling visualizer.")
                    try:
                        self._manager.toggle_visibility()
                    except Exception as exc:
                        logging.warning("Hotkey toggle error: %s", exc)
        finally:
            user32.UnregisterHotKey(None, HOTKEY_ID)
            self._manager.hotkey_registered = False


class DesktopAppManager:
    def __init__(self, uvicorn_server: uvicorn.Server | None = None) -> None:
        self.uvicorn_server = uvicorn_server
        self.auto_popup_enabled: bool = True
        self.is_visible: bool = False
        self.dismissed_for_current_play: bool = False
        self.dismissed_track_id: str | None = None
        self.last_live_track_id: str | None = None
        self.last_live_status: str = "standby"
        self.quitting: bool = False
        self.hotkey_registered: bool = False
        self.tray_active: bool = False
        self.windows: list[Any] = []
        self.tray_icon: pystray.Icon | None = None
        self.hotkey_thread: GlobalHotkeyThread | None = None
        self._lock = threading.Lock()

    def get_status_dict(self) -> dict[str, Any]:
        with self._lock:
            return {
                "visible": self.is_visible,
                "auto_popup": self.auto_popup_enabled,
                "dismissed": self.dismissed_for_current_play,
                "windows": len(self.windows),
                "tray_active": self.tray_active,
                "hotkey_registered": self.hotkey_registered,
                "last_live_status": self.last_live_status,
                "last_live_track_id": self.last_live_track_id,
            }

    def _update_tray_menu(self) -> None:
        icon = self.tray_icon
        if icon is not None:
            try:
                icon.update_menu()
            except Exception:
                pass

    def handle_status_update(
        self, mode: str, status: str, track_id: str | None = None
    ) -> None:
        should_show = False
        with self._lock:
            if mode != "live" or self.quitting:
                return
            self.last_live_status = status

            if status in ("paused", "stopped", "standby"):
                self.dismissed_for_current_play = False
                self.dismissed_track_id = None

            if track_id and track_id != self.last_live_track_id:
                self.last_live_track_id = track_id
                self.dismissed_for_current_play = False
                self.dismissed_track_id = None

            if status == "playing":
                if (
                    self.auto_popup_enabled
                    and not self.dismissed_for_current_play
                    and not self.is_visible
                    and self.windows
                ):
                    should_show = True

        if should_show:
            logging.info(
                "Spotify playing (%s) — auto-showing visualizer window(s).",
                track_id or "active",
            )
            self.show_windows(clear_dismiss=True)

    def show_windows(self, clear_dismiss: bool = True) -> None:
        with self._lock:
            if self.quitting or not self.windows:
                return
            if clear_dismiss:
                self.dismissed_for_current_play = False
                self.dismissed_track_id = None
            self.is_visible = True
            targets = list(self.windows)

        for win in targets:
            try:
                win.show()
                win.restore()
                if not _force_foreground(win):
                    # Fallback on_top pulse if HWND unavailable
                    try:
                        win.on_top = True
                        threading.Timer(0.2, lambda w=win: setattr(w, "on_top", False)).start()
                    except Exception:
                        pass
            except Exception as exc:
                logging.warning("Failed showing window: %s", exc)

    def hide_windows(self, mark_dismissed: bool = False) -> None:
        with self._lock:
            if mark_dismissed:
                self.dismissed_for_current_play = True
                self.dismissed_track_id = self.last_live_track_id
            self.is_visible = False
            targets = list(self.windows)

        for win in targets:
            try:
                win.hide()
            except Exception as exc:
                logging.warning("Failed hiding window: %s", exc)

    def dismiss(self) -> None:
        logging.info(
            "Visualizer dismissed — hiding until pause/resume, track change, Ctrl+Shift+L, or tray Show."
        )
        self.hide_windows(mark_dismissed=True)

    def toggle_visibility(self) -> None:
        with self._lock:
            currently_visible = self.is_visible
        if currently_visible:
            self.dismiss()
        else:
            self.show_windows(clear_dismiss=True)

    def toggle_auto_popup(self) -> None:
        with self._lock:
            self.auto_popup_enabled = not self.auto_popup_enabled
            enabled = self.auto_popup_enabled
        logging.info("Auto-Popup set to %s", enabled)
        self._update_tray_menu()

    def toggle_demo_mode(self) -> None:
        next_demo = not controller.demo_mode
        loop = controller.event_loop
        if loop is not None:
            asyncio.run_coroutine_threadsafe(
                controller.handle_command(
                    {
                        "type": "set_demo",
                        "enabled": next_demo,
                        "with_loading": next_demo,
                    }
                ),
                loop,
            )
        if next_demo:
            self.show_windows(clear_dismiss=True)
        logging.info("Demo Mode toggled to %s", next_demo)
        self._update_tray_menu()

    def set_demo_enabled(self, enabled: bool) -> None:
        loop = controller.event_loop
        if loop is not None:
            asyncio.run_coroutine_threadsafe(
                controller.handle_command(
                    {"type": "set_demo", "enabled": enabled, "with_loading": False}
                ),
                loop,
            )
        self._update_tray_menu()

    def quit_app(self) -> None:
        with self._lock:
            if self.quitting:
                return
            self.quitting = True
            targets = list(self.windows)

        logging.info("Quitting Kinetic Lyric Visualizer.")
        if self.hotkey_thread is not None:
            self.hotkey_thread.stop()
        if self.tray_icon is not None:
            try:
                self.tray_icon.stop()
            except Exception:
                pass
            self.tray_active = False
        if self.uvicorn_server is not None:
            self.uvicorn_server.should_exit = True
        for win in targets:
            try:
                win.destroy()
            except Exception:
                pass


def _wait_for_server(timeout_sec: float = 8.0) -> bool:
    deadline = time.monotonic() + timeout_sec
    while time.monotonic() < deadline:
        try:
            r = httpx.get(f"{BASE_URL}/api/health", timeout=0.6)
            if r.status_code == 200:
                return True
        except Exception:
            pass
        time.sleep(0.12)
    return False


def _ordered_screens() -> list[Any]:
    screens = list(webview.screens)
    if not screens:
        return []
    return sorted(screens, key=lambda s: (0 if (s.x == 0 and s.y == 0) else 1, s.x, s.y))


def _create_visualizer_windows(manager: DesktopAppManager, js_api: JsApi) -> list[Any]:
    screens = _ordered_screens()
    windows: list[Any] = []

    def _attach_closing_handler(win: Any) -> None:
        def _on_closing() -> bool:
            if manager.quitting:
                return True
            manager.dismiss()
            return False

        win.events.closing += _on_closing

    if screens:
        primary = screens[0]
        logging.info(
            "Creating primary window on screen 0: %dx%d at (%d,%d)",
            primary.width,
            primary.height,
            primary.x,
            primary.y,
        )
        w_main = webview.create_window(
            title="Kinetic Lyric Visualizer — Main",
            url=f"{BASE_URL}/?screen=main&native=1",
            js_api=js_api,
            x=primary.x,
            y=primary.y,
            width=primary.width,
            height=primary.height,
            screen=primary,
            frameless=True,
            fullscreen=True,
            hidden=True,
            easy_drag=False,
            background_color="#0A0A0A",
        )
        if w_main is not None:
            _attach_closing_handler(w_main)
            windows.append(w_main)

        if len(screens) >= 2:
            secondary = screens[1]
            logging.info(
                "Detected 2+ monitors — creating secondary window on screen 1: %dx%d at (%d,%d)",
                secondary.width,
                secondary.height,
                secondary.x,
                secondary.y,
            )
            w_sec = webview.create_window(
                title="Kinetic Lyric Visualizer — Secondary",
                url=f"{BASE_URL}/?screen=secondary&native=1",
                js_api=js_api,
                x=secondary.x,
                y=secondary.y,
                width=secondary.width,
                height=secondary.height,
                screen=secondary,
                frameless=True,
                fullscreen=True,
                hidden=True,
                easy_drag=False,
                background_color="#0A0A0A",
            )
            if w_sec is not None:
                _attach_closing_handler(w_sec)
                windows.append(w_sec)
    else:
        logging.warning("No screens returned by pywebview — creating fallback primary window.")
        w_main = webview.create_window(
            title="Kinetic Lyric Visualizer — Main",
            url=f"{BASE_URL}/?screen=main&native=1",
            js_api=js_api,
            width=1280,
            height=720,
            frameless=True,
            fullscreen=True,
            hidden=True,
            easy_drag=False,
            background_color="#0A0A0A",
        )
        if w_main is not None:
            _attach_closing_handler(w_main)
            windows.append(w_main)

    return windows


def _start_tray_icon(manager: DesktopAppManager) -> pystray.Icon:
    menu = pystray.Menu(
        pystray.MenuItem(
            "Show (Ctrl+Shift+L)",
            lambda icon, item: manager.show_windows(clear_dismiss=True),
            default=True,
        ),
        pystray.MenuItem(
            "Hide",
            lambda icon, item: manager.hide_windows(mark_dismissed=True),
        ),
        pystray.Menu.SEPARATOR,
        pystray.MenuItem(
            "Toggle Auto-Popup",
            lambda icon, item: manager.toggle_auto_popup(),
            checked=lambda item: manager.auto_popup_enabled,
        ),
        pystray.MenuItem(
            "Demo Mode",
            lambda icon, item: manager.toggle_demo_mode(),
            checked=lambda item: controller.demo_mode,
        ),
        pystray.Menu.SEPARATOR,
        pystray.MenuItem("Quit", lambda icon, item: manager.quit_app()),
    )
    icon = pystray.Icon(
        name="kinetic-lyric-visualizer",
        icon=build_tray_icon_image(64),
        title="Kinetic Lyric Visualizer (Ctrl+Shift+L)",
        menu=menu,
    )
    manager.tray_icon = icon

    def _run_tray() -> None:
        manager.tray_active = True
        try:
            icon.run()
        finally:
            manager.tray_active = False

    threading.Thread(target=_run_tray, daemon=True, name="TrayIconThread").start()
    return icon


def main() -> None:
    parser = argparse.ArgumentParser(description="Kinetic Lyric Visualizer Desktop App")
    parser.add_argument("--show", action="store_true", help="Show window immediately on launch")
    parser.add_argument("--demo", action="store_true", help="Start directly in Demo Mode")
    args = parser.parse_args()

    _configure_logging()
    mutex_handle, already_running = _acquire_single_instance_mutex()
    if already_running:
        logging.info("Existing instance detected — requesting window show and exiting.")
        _notify_existing_instance_show()
        sys.exit(0)

    config = uvicorn.Config(
        app,
        host=HOST,
        port=PORT,
        log_level="warning",
        log_config=None,
        access_log=False,
    )
    server = uvicorn.Server(config)
    server.install_signal_handlers = lambda: None

    manager = DesktopAppManager(uvicorn_server=server)
    controller.on_status_update = manager.handle_status_update
    controller.on_dismiss_request = manager.dismiss
    controller.on_show_request = lambda: manager.show_windows(clear_dismiss=True)
    controller.on_toggle_request = manager.toggle_visibility
    controller.get_desktop_status = manager.get_status_dict

    server_thread = threading.Thread(
        target=server.run, daemon=True, name="FastAPIServerThread"
    )
    server_thread.start()

    if not _wait_for_server(timeout_sec=8.0):
        logging.error("FastAPI backend failed to respond at %s/api/health", BASE_URL)
        sys.exit(1)

    logging.info("FastAPI backend ready at %s", BASE_URL)
    js_api = JsApi(manager)
    manager.windows = _create_visualizer_windows(manager, js_api)

    def _on_webview_ready() -> None:
        _start_tray_icon(manager)
        hk = GlobalHotkeyThread(manager)
        manager.hotkey_thread = hk
        hk.start()
        hk._ready_event.wait(timeout=1.5)

        if args.demo:
            manager.set_demo_enabled(True)
        if args.show or args.demo:
            manager.show_windows(clear_dismiss=True)
        elif (
            manager.auto_popup_enabled
            and manager.last_live_status == "playing"
            and not manager.dismissed_for_current_play
        ):
            manager.show_windows(clear_dismiss=True)
        logging.info(
            "Desktop app ready (%d window(s), tray=%s, hotkey=%s).",
            len(manager.windows),
            manager.tray_active,
            manager.hotkey_registered,
        )

    try:
        webview.start(
            _on_webview_ready,
            gui="edgechromium",
            debug=False,
        )
    finally:
        manager.quit_app()
        _ = mutex_handle


if __name__ == "__main__":
    main()

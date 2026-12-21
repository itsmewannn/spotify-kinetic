from __future__ import annotations

import asyncio
import json
import time
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any, Callable

from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from pydantic import BaseModel

from backend.lyrics import SCENES, fetch_lyrics, get_demo_payload
from backend.smtc import SMTC_AVAILABLE, SpotifySMTCClient
from backend.spotify_url import SpotifyUrlError, resolve_spotify_track_url

ROOT_DIR = Path(__file__).resolve().parent.parent
FRONTEND_DIR = ROOT_DIR / "frontend"


class ConnectionManager:
    def __init__(self) -> None:
        self.active_connections: list[WebSocket] = []

    async def connect(self, ws: WebSocket) -> None:
        await ws.accept()
        self.active_connections.append(ws)

    def disconnect(self, ws: WebSocket) -> None:
        if ws in self.active_connections:
            self.active_connections.remove(ws)

    async def broadcast(self, message: dict[str, Any]) -> None:
        if not self.active_connections:
            return
        payload = json.dumps(message)
        stale: list[WebSocket] = []
        for ws in list(self.active_connections):
            try:
                await ws.send_text(payload)
            except Exception:
                stale.append(ws)
        for ws in stale:
            self.disconnect(ws)


class VisualizerController:
    def __init__(self, manager: ConnectionManager) -> None:
        self.manager = manager
        self.smtc = SpotifySMTCClient()
        self.demo_payload = get_demo_payload()

        self.demo_mode = False
        self.demo_vibe: str | None = None  # None=showcase | hype | sad | chill
        self.demo_paused = False
        self.demo_start_mono = time.monotonic()
        self.demo_pause_pos = 0.0
        self.demo_loading_until = 0.0
        self.forced_scene: str | None = None

        # Direct Spotify URL playback mode (CLI --url / interactive paste fallback)
        self.url_mode: bool = False
        self.url_track: dict[str, Any] | None = None
        self.url_lyrics: dict[str, Any] = {
            "status": "none",
            "lines": [],
            "plain_lyrics": None,
        }
        self.url_duration: float = 180.0
        self.url_paused: bool = False
        self.url_start_mono: float = time.monotonic()
        self.url_pause_pos: float = 0.0

        self.current_spotify_track_id: str | None = None
        self.current_spotify_lyrics: dict[str, Any] = {
            "status": "none",
            "lines": [],
            "plain_lyrics": None,
        }
        self.current_lyrics_task: asyncio.Task[None] | None = None
        self.last_spotify_state: dict[str, Any] = {
            "available": SMTC_AVAILABLE,
            "active": False,
            "status": "standby",
            "track": None,
            "position": 0.0,
            "duration": 0.0,
        }

        self._running = False
        self._poll_task: asyncio.Task[None] | None = None
        self._last_sync_status: str = ""
        self._last_sync_pos: float = -1.0

        # Desktop wrapper lifecycle callbacks
        self.on_status_update: Callable[[str, str, str | None], None] | None = None
        self.on_dismiss_request: Callable[[], None] | None = None
        self.on_show_request: Callable[[], None] | None = None
        self.on_toggle_request: Callable[[], None] | None = None
        self.get_desktop_status: Callable[[], dict[str, Any]] | None = None
        self.event_loop: asyncio.AbstractEventLoop | None = None

    def _demo_position(self) -> float:
        dur = self.demo_payload["duration"]
        if self.demo_paused:
            return max(0.0, min(dur, self.demo_pause_pos))
        elapsed = max(0.0, time.monotonic() - self.demo_start_mono)
        return elapsed % dur

    def _url_position(self) -> float:
        dur = max(1.0, float(self.url_duration or 180.0))
        if self.url_paused:
            return max(0.0, min(dur, self.url_pause_pos))
        elapsed = max(0.0, time.monotonic() - self.url_start_mono)
        return elapsed % dur

    async def load_url_track(self, raw_url: str) -> dict[str, Any]:
        meta = await resolve_spotify_track_url(raw_url)
        self.demo_mode = False
        self.demo_loading_until = 0.0
        self.url_mode = True
        self.url_track = meta
        self.url_paused = False
        self.url_pause_pos = 0.0
        self.url_duration = 180.0
        self.url_start_mono = time.monotonic()
        self.url_lyrics = {
            "status": "fetching",
            "lines": [],
            "plain_lyrics": None,
        }
        await self.manager.broadcast(self.build_full_state())

        lyrics = await fetch_lyrics(
            title=meta["title"],
            artist=meta.get("artist", ""),
            album=meta.get("album", ""),
            duration=float(meta.get("duration") or 0.0),
        )
        lines = lyrics.get("lines") or []
        if lines:
            self.url_duration = max(15.0, float(meta.get("duration") or 0.0), float(lines[-1]["end"]) + 3.0)
        else:
            self.url_duration = max(15.0, float(meta.get("duration") or 180.0))

        self.url_lyrics = lyrics
        self.url_start_mono = time.monotonic()
        self.url_pause_pos = 0.0
        await self.manager.broadcast(self.build_full_state())

        if self.on_show_request is not None:
            try:
                self.on_show_request()
            except Exception:
                pass

        return {
            "track": meta,
            "lyrics_status": lyrics.get("status", "none"),
            "vibe": lyrics.get("vibe"),
            "duration": self.url_duration,
        }

    def build_full_state(self) -> dict[str, Any]:
        now_mono = time.monotonic()
        if self.demo_mode:
            is_fetching = now_mono < self.demo_loading_until
            status = "fetching" if is_fetching else ("paused" if self.demo_paused else "playing")
            lyrics = (
                {"status": "fetching", "lines": [], "plain_lyrics": None}
                if is_fetching
                else self.demo_payload["lyrics"]
            )
            return {
                "type": "state",
                "mode": "demo",
                "smtc_available": SMTC_AVAILABLE,
                "status": status,
                "track": self.demo_payload["track"],
                "position": round(self._demo_position(), 3),
                "duration": self.demo_payload["duration"],
                "lyrics": lyrics,
                "vibe": lyrics.get("vibe"),
                "forced_scene": self.forced_scene,
                "server_ts": time.time(),
            }

        if self.url_mode and self.url_track is not None:
            lyrics_status = self.url_lyrics.get("status", "none")
            status = (
                "fetching"
                if lyrics_status == "fetching"
                else ("paused" if self.url_paused else "playing")
            )
            return {
                "type": "state",
                "mode": "url",
                "smtc_available": SMTC_AVAILABLE,
                "status": status,
                "track": self.url_track,
                "position": round(self._url_position(), 3),
                "duration": round(float(self.url_duration), 3),
                "lyrics": self.url_lyrics,
                "vibe": self.url_lyrics.get("vibe"),
                "forced_scene": self.forced_scene,
                "server_ts": time.time(),
            }

        spotify = self.last_spotify_state
        is_fetching = now_mono < self.demo_loading_until
        if is_fetching:
            return {
                "type": "state",
                "mode": "live",
                "smtc_available": SMTC_AVAILABLE,
                "status": "fetching",
                "track": spotify.get("track") or self.demo_payload["track"],
                "position": round(float(spotify.get("position") or 0.0), 3),
                "duration": float(spotify.get("duration") or 0.0),
                "lyrics": {"status": "fetching", "lines": [], "plain_lyrics": None},
                "vibe": None,
                "forced_scene": self.forced_scene,
                "server_ts": time.time(),
            }

        lyrics_status = self.current_spotify_lyrics.get("status", "none")
        state_status = spotify.get("status", "standby")
        if spotify.get("active") and lyrics_status == "fetching":
            state_status = "fetching"

        return {
            "type": "state",
            "mode": "live",
            "smtc_available": SMTC_AVAILABLE,
            "status": state_status,
            "track": spotify.get("track"),
            "position": round(float(spotify.get("position") or 0.0), 3),
            "duration": float(spotify.get("duration") or 0.0),
            "lyrics": self.current_spotify_lyrics,
            "vibe": self.current_spotify_lyrics.get("vibe"),
            "forced_scene": self.forced_scene,
            "server_ts": time.time(),
        }

    def build_sync_pulse(self) -> dict[str, Any]:
        if self.demo_mode:
            is_fetching = time.monotonic() < self.demo_loading_until
            status = "fetching" if is_fetching else ("paused" if self.demo_paused else "playing")
            return {
                "type": "sync",
                "mode": "demo",
                "status": status,
                "position": round(self._demo_position(), 3),
                "duration": self.demo_payload["duration"],
                "track_id": self.demo_payload["track"]["id"],
                "forced_scene": self.forced_scene,
                "server_ts": time.time(),
            }

        if self.url_mode and self.url_track is not None:
            lyrics_status = self.url_lyrics.get("status", "none")
            status = (
                "fetching"
                if lyrics_status == "fetching"
                else ("paused" if self.url_paused else "playing")
            )
            return {
                "type": "sync",
                "mode": "url",
                "status": status,
                "position": round(self._url_position(), 3),
                "duration": round(float(self.url_duration), 3),
                "track_id": self.url_track["id"],
                "forced_scene": self.forced_scene,
                "server_ts": time.time(),
            }

        spotify = self.last_spotify_state
        track = spotify.get("track")
        return {
            "type": "sync",
            "mode": "live",
            "status": spotify.get("status", "standby"),
            "position": round(float(spotify.get("position") or 0.0), 3),
            "duration": float(spotify.get("duration") or 0.0),
            "track_id": track["id"] if track else None,
            "forced_scene": self.forced_scene,
            "server_ts": time.time(),
        }

    async def _fetch_lyrics_for_track(
        self, track_id: str, title: str, artist: str, album: str, duration: float
    ) -> None:
        try:
            lyrics = await fetch_lyrics(
                title=title, artist=artist, album=album, duration=duration
            )
            if self.current_spotify_track_id != track_id:
                return
            self.current_spotify_lyrics = lyrics
            if not self.demo_mode:
                await self.manager.broadcast(self.build_full_state())
        except asyncio.CancelledError:
            return
        except Exception:
            if self.current_spotify_track_id != track_id:
                return
            self.current_spotify_lyrics = {
                "status": "none",
                "lines": [],
                "plain_lyrics": None,
            }
            if not self.demo_mode:
                await self.manager.broadcast(self.build_full_state())

    async def handle_command(self, message: dict[str, Any]) -> None:
        cmd = message.get("type")
        if cmd == "set_demo":
            enabled = bool(message.get("enabled"))
            with_loading = bool(message.get("with_loading", False))
            self.demo_mode = enabled
            self.url_mode = False
            self.demo_paused = False
            self.demo_pause_pos = 0.0
            self.demo_start_mono = time.monotonic()
            if enabled and with_loading:
                self.demo_loading_until = time.monotonic() + 1.4
            elif not enabled:
                self.demo_loading_until = 0.0
            await self.manager.broadcast(self.build_full_state())

        elif cmd == "load_url":
            raw_url = str(message.get("url") or "").strip()
            if raw_url:
                try:
                    await self.load_url_track(raw_url)
                except SpotifyUrlError as exc:
                    await self.manager.broadcast(
                        {"type": "error", "message": str(exc)}
                    )

        elif cmd == "exit_url_mode":
            self.url_mode = False
            self.url_paused = False
            self.url_pause_pos = 0.0
            await self.manager.broadcast(self.build_full_state())

        elif cmd == "demo_seek":
            if self.demo_mode:
                dur = self.demo_payload["duration"]
                pos = max(0.0, min(dur - 0.05, float(message.get("position", 0.0))))
                self.demo_pause_pos = pos
                self.demo_start_mono = time.monotonic() - pos
                await self.manager.broadcast(self.build_sync_pulse())

        elif cmd == "demo_play_pause":
            if self.demo_mode:
                if self.demo_paused:
                    self.demo_paused = False
                    self.demo_start_mono = time.monotonic() - self.demo_pause_pos
                else:
                    self.demo_pause_pos = self._demo_position()
                    self.demo_paused = True
                await self.manager.broadcast(self.build_full_state())

        elif cmd == "set_forced_scene":
            scene = message.get("scene")
            if scene in SCENES:
                self.forced_scene = scene
            else:
                self.forced_scene = None
            await self.manager.broadcast(self.build_full_state())

        elif cmd == "trigger_loading_preview":
            dur = float(message.get("duration", 1.5))
            dur = max(0.4, min(6.0, dur))
            self.demo_loading_until = time.monotonic() + dur
            await self.manager.broadcast(self.build_full_state())

        elif cmd == "demo_cycle_vibe":
            cycle = [None, "hype", "sad", "chill"]
            idx = cycle.index(self.demo_vibe) if self.demo_vibe in cycle else 0
            self.demo_vibe = cycle[(idx + 1) % len(cycle)]
            self.demo_payload = get_demo_payload(vibe_override=self.demo_vibe)
            self.demo_start_mono = time.monotonic()
            self.demo_pause_pos = 0.0
            await self.manager.broadcast(self.build_full_state())

        elif cmd == "demo_set_vibe":
            req = message.get("vibe")
            self.demo_vibe = req if req in {"hype", "sad", "chill"} else None
            self.demo_payload = get_demo_payload(vibe_override=self.demo_vibe)
            self.demo_start_mono = time.monotonic()
            self.demo_pause_pos = 0.0
            await self.manager.broadcast(self.build_full_state())

        elif cmd == "media_control":
            action = str(message.get("action") or "")
            if action not in {"play_pause", "next_track", "prev_track"}:
                return
            if self.demo_mode:
                dur = self.demo_payload["duration"]
                if action == "play_pause":
                    if self.demo_paused:
                        self.demo_paused = False
                        self.demo_start_mono = time.monotonic() - self.demo_pause_pos
                    else:
                        self.demo_pause_pos = self._demo_position()
                        self.demo_paused = True
                    await self.manager.broadcast(self.build_full_state())
                elif action == "next_track":
                    pos = (self._demo_position() + 3.0) % dur
                    self.demo_pause_pos = pos
                    self.demo_start_mono = time.monotonic() - pos
                    await self.manager.broadcast(self.build_sync_pulse())
                elif action == "prev_track":
                    pos = (self._demo_position() - 3.0) % dur
                    self.demo_pause_pos = pos
                    self.demo_start_mono = time.monotonic() - pos
                    await self.manager.broadcast(self.build_sync_pulse())
            elif self.url_mode:
                dur = max(1.0, float(self.url_duration or 180.0))
                if action == "play_pause":
                    if self.url_paused:
                        self.url_paused = False
                        self.url_start_mono = time.monotonic() - self.url_pause_pos
                    else:
                        self.url_pause_pos = self._url_position()
                        self.url_paused = True
                    await self.manager.broadcast(self.build_full_state())
                elif action == "next_track":
                    pos = (self._url_position() + 5.0) % dur
                    self.url_pause_pos = pos
                    self.url_start_mono = time.monotonic() - pos
                    await self.manager.broadcast(self.build_sync_pulse())
                elif action == "prev_track":
                    pos = (self._url_position() - 5.0) % dur
                    self.url_pause_pos = pos
                    self.url_start_mono = time.monotonic() - pos
                    await self.manager.broadcast(self.build_sync_pulse())
            else:
                await self.smtc.send_media_command(action)
                await asyncio.sleep(0.15)
                state = await self.smtc.get_spotify_state()
                self.last_spotify_state = state
                await self.manager.broadcast(self.build_sync_pulse())

        elif cmd == "dismiss_window":
            if self.on_dismiss_request is not None:
                try:
                    self.on_dismiss_request()
                except Exception:
                    pass

    async def start(self) -> None:
        self._running = True
        self.event_loop = asyncio.get_running_loop()
        self._poll_task = asyncio.create_task(self._run_loop())

    async def stop(self) -> None:
        self._running = False
        if self._poll_task:
            self._poll_task.cancel()
            try:
                await self._poll_task
            except asyncio.CancelledError:
                pass
        if self.current_lyrics_task:
            self.current_lyrics_task.cancel()
            try:
                await self.current_lyrics_task
            except asyncio.CancelledError:
                pass

    async def _run_loop(self) -> None:
        was_demo_loading = False
        while self._running:
            try:
                now_mono = time.monotonic()
                is_demo_loading = now_mono < self.demo_loading_until

                if self.demo_mode:
                    if was_demo_loading and not is_demo_loading:
                        await self.manager.broadcast(self.build_full_state())
                    else:
                        await self.manager.broadcast(self.build_sync_pulse())
                    was_demo_loading = is_demo_loading
                    if self.on_status_update is not None:
                        try:
                            demo_st = (
                                "fetching"
                                if is_demo_loading
                                else ("paused" if self.demo_paused else "playing")
                            )
                            self.on_status_update(
                                "demo", demo_st, self.demo_payload["track"]["id"]
                            )
                        except Exception:
                            pass
                    await asyncio.sleep(0.25)
                    continue

                if self.url_mode and self.url_track is not None:
                    await self.manager.broadcast(self.build_sync_pulse())
                    if self.on_status_update is not None:
                        try:
                            url_st = (
                                "fetching"
                                if self.url_lyrics.get("status") == "fetching"
                                else ("paused" if self.url_paused else "playing")
                            )
                            self.on_status_update("url", url_st, self.url_track["id"])
                        except Exception:
                            pass
                    await asyncio.sleep(0.25)
                    continue

                if was_demo_loading and not is_demo_loading:
                    await self.manager.broadcast(self.build_full_state())
                was_demo_loading = is_demo_loading

                state = await self.smtc.get_spotify_state()
                self.last_spotify_state = state
                track = state.get("track")
                track_id = track["id"] if track else None

                if track_id != self.current_spotify_track_id:
                    self.current_spotify_track_id = track_id
                    if self.current_lyrics_task and not self.current_lyrics_task.done():
                        self.current_lyrics_task.cancel()

                    if track_id and track:
                        self.current_spotify_lyrics = {
                            "status": "fetching",
                            "lines": [],
                            "plain_lyrics": None,
                        }
                        await self.manager.broadcast(self.build_full_state())
                        self.current_lyrics_task = asyncio.create_task(
                            self._fetch_lyrics_for_track(
                                track_id=track_id,
                                title=track["title"],
                                artist=track["artist"],
                                album=track.get("album", ""),
                                duration=float(state.get("duration") or 0.0),
                            )
                        )
                    else:
                        self.current_spotify_lyrics = {
                            "status": "none",
                            "lines": [],
                            "plain_lyrics": None,
                        }
                        await self.manager.broadcast(self.build_full_state())
                else:
                    status = state.get("status", "standby")
                    pos = float(state.get("position") or 0.0)
                    should_sync = (
                        status == "playing"
                        or status != self._last_sync_status
                        or abs(pos - self._last_sync_pos) > 0.35
                    )
                    if should_sync:
                        await self.manager.broadcast(self.build_sync_pulse())
                        self._last_sync_status = status
                        self._last_sync_pos = pos

                if self.on_status_update is not None:
                    try:
                        self.on_status_update(
                            "live", state.get("status", "standby"), track_id
                        )
                    except Exception:
                        pass

            except asyncio.CancelledError:
                break
            except Exception:
                pass

            await asyncio.sleep(0.25)


manager = ConnectionManager()
controller = VisualizerController(manager)


@asynccontextmanager
async def lifespan(app: FastAPI):
    await controller.start()
    try:
        yield
    finally:
        await controller.stop()


app = FastAPI(title="Kinetic Typography Lyric Visualizer", lifespan=lifespan)

app.mount("/static", StaticFiles(directory=str(FRONTEND_DIR)), name="static")


@app.get("/")
async def index() -> FileResponse:
    return FileResponse(str(FRONTEND_DIR / "index.html"))


@app.get("/api/health")
async def health() -> JSONResponse:
    spotify = controller.last_spotify_state or {}
    if controller.demo_mode:
        active_vibe = controller.demo_payload["lyrics"].get("vibe")
        active_track = controller.demo_payload["track"]
        active_mode = "demo"
    elif controller.url_mode and controller.url_track is not None:
        active_vibe = controller.url_lyrics.get("vibe")
        active_track = controller.url_track
        active_mode = "url"
    else:
        active_vibe = controller.current_spotify_lyrics.get("vibe")
        active_track = spotify.get("track")
        active_mode = "live"
    payload: dict[str, Any] = {
        "status": "ok",
        "mode": active_mode,
        "smtc_available": SMTC_AVAILABLE,
        "demo_mode": controller.demo_mode,
        "url_mode": controller.url_mode,
        "clients": len(manager.active_connections),
        "spotify_status": spotify.get("status", "standby"),
        "spotify_track": active_track,
        "vibe": active_vibe,
    }
    if controller.get_desktop_status is not None:
        try:
            payload["desktop"] = controller.get_desktop_status()
        except Exception:
            pass
    return JSONResponse(payload)


class UrlLoadRequest(BaseModel):
    url: str


@app.post("/api/url")
async def api_load_url(body: UrlLoadRequest) -> JSONResponse:
    try:
        info = await controller.load_url_track(body.url)
    except SpotifyUrlError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return JSONResponse({"status": "ok", **info})


@app.post("/api/window/toggle")
async def window_toggle() -> JSONResponse:
    if controller.on_toggle_request is not None:
        controller.on_toggle_request()
    return JSONResponse({"status": "ok"})


@app.post("/api/media/{action}")
async def media_action(action: str) -> JSONResponse:
    if action not in {"play_pause", "next_track", "prev_track"}:
        raise HTTPException(status_code=400, detail="Unsupported media action")
    await controller.handle_command({"type": "media_control", "action": action})
    return JSONResponse({"status": "ok", "action": action})


@app.post("/api/window/show")
async def window_show() -> JSONResponse:
    if controller.on_show_request is not None:
        controller.on_show_request()
    return JSONResponse({"status": "ok"})


@app.post("/api/window/hide")
async def window_hide() -> JSONResponse:
    if controller.on_dismiss_request is not None:
        controller.on_dismiss_request()
    return JSONResponse({"status": "ok"})


@app.websocket("/ws")
async def websocket_endpoint(ws: WebSocket) -> None:
    await manager.connect(ws)
    try:
        await ws.send_text(json.dumps(controller.build_full_state()))
        while True:
            raw = await ws.receive_text()
            try:
                msg = json.loads(raw)
                if isinstance(msg, dict):
                    await controller.handle_command(msg)
            except json.JSONDecodeError:
                continue
    except WebSocketDisconnect:
        manager.disconnect(ws)
    except Exception:
        manager.disconnect(ws)

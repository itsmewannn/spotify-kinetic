from __future__ import annotations

import asyncio
import time
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any

try:
    from winrt.windows.media.control import (
        GlobalSystemMediaTransportControlsSessionManager as MediaManager,
        GlobalSystemMediaTransportControlsSessionPlaybackStatus as PlaybackStatus,
    )

    SMTC_AVAILABLE = True
except ImportError:
    MediaManager = None
    PlaybackStatus = None
    SMTC_AVAILABLE = False


@dataclass
class SMTCState:
    available: bool
    active: bool
    status: str  # "playing" | "paused" | "stopped" | "standby"
    track: dict[str, Any] | None
    position: float
    duration: float
    source: str | None = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "available": self.available,
            "active": self.active,
            "status": self.status,
            "track": self.track,
            "position": round(self.position, 3),
            "duration": round(self.duration, 3),
            "source": self.source,
        }


def _timedelta_to_seconds(value: Any) -> float:
    if value is None:
        return 0.0
    total = getattr(value, "total_seconds", None)
    if callable(total):
        return max(0.0, float(total()))
    duration_100ns = getattr(value, "duration", None)
    if duration_100ns is not None:
        return max(0.0, float(duration_100ns) / 10_000_000.0)
    return 0.0


def _map_status(raw_status: Any) -> str:
    if PlaybackStatus is not None:
        if raw_status == PlaybackStatus.PLAYING:
            return "playing"
        if raw_status == PlaybackStatus.PAUSED:
            return "paused"
        if raw_status == PlaybackStatus.STOPPED:
            return "stopped"
    try:
        numeric = int(raw_status)
        if numeric == 4:
            return "playing"
        if numeric == 5:
            return "paused"
        if numeric == 3:
            return "stopped"
    except (TypeError, ValueError):
        pass
    return "standby"


class SpotifySMTCClient:
    def __init__(self) -> None:
        self._manager: Any = None
        self._last_track_id: str | None = None
        self._last_raw_pos: float = 0.0
        self._last_observed_mono: float = time.monotonic()

    async def _ensure_manager(self) -> Any:
        if self._manager is not None:
            return self._manager
        self._manager = await asyncio.wait_for(
            MediaManager.request_async(), timeout=2.0
        )
        return self._manager

    _EXCLUDED_BROWSERS = (
        "chrome",
        "msedge",
        "edge",
        "firefox",
        "brave",
        "opera",
        "vivaldi",
        "arc",
        "chromium",
        "safari",
    )

    def _find_spotify_session(self, manager: Any) -> tuple[Any | None, str | None]:
        candidates: list[tuple[int, Any, str]] = []
        for session in manager.get_sessions():
            source_id = getattr(session, "source_app_user_model_id", "") or ""
            low = source_id.lower()
            # Never allow browser tabs to hijack SMTC targeting
            if any(b in low for b in self._EXCLUDED_BROWSERS):
                continue
            is_spotify = (
                low == "spotify.exe"
                or "spotifyab.spotifymusic" in low
                or "spotify" in low
            )
            if not is_spotify:
                continue

            status_rank = 0
            try:
                pb = session.get_playback_info()
                st = _map_status(getattr(pb, "playback_status", None))
                if st == "playing":
                    status_rank = 2
                elif st == "paused":
                    status_rank = 1
            except Exception:
                pass
            candidates.append((status_rank, session, source_id))

        if not candidates:
            return None, None
        candidates.sort(key=lambda item: item[0], reverse=True)
        _, best_session, best_source = candidates[0]
        return best_session, best_source

    def _interpolate_position(
        self,
        track_id: str,
        raw_pos: float,
        duration: float,
        status: str,
        last_updated_time: Any,
    ) -> float:
        now_mono = time.monotonic()
        pos = raw_pos

        if status == "playing":
            used_updated_time = False
            if isinstance(last_updated_time, datetime) and last_updated_time.year >= 2020:
                dt = last_updated_time
                if dt.tzinfo is None:
                    dt = dt.replace(tzinfo=timezone.utc)
                elapsed = max(0.0, (datetime.now(timezone.utc) - dt).total_seconds())
                if duration <= 0 or elapsed < duration + 15.0:
                    pos = raw_pos + elapsed
                    used_updated_time = True

            if not used_updated_time:
                if (
                    self._last_track_id == track_id
                    and abs(raw_pos - self._last_raw_pos) < 0.05
                ):
                    pos = raw_pos + max(0.0, now_mono - self._last_observed_mono)
                else:
                    self._last_track_id = track_id
                    self._last_raw_pos = raw_pos
                    self._last_observed_mono = now_mono
            else:
                self._last_track_id = track_id
                self._last_raw_pos = raw_pos
                self._last_observed_mono = now_mono
        else:
            self._last_track_id = track_id
            self._last_raw_pos = raw_pos
            self._last_observed_mono = now_mono

        if duration > 0:
            pos = min(duration, max(0.0, pos))
        else:
            pos = max(0.0, pos)
        return pos

    async def get_spotify_state(self) -> dict[str, Any]:
        if not SMTC_AVAILABLE:
            return SMTCState(
                available=False,
                active=False,
                status="standby",
                track=None,
                position=0.0,
                duration=0.0,
            ).to_dict()

        try:
            manager = await self._ensure_manager()
            session, source_id = self._find_spotify_session(manager)
        except Exception:
            self._manager = None
            return SMTCState(
                available=True,
                active=False,
                status="standby",
                track=None,
                position=0.0,
                duration=0.0,
            ).to_dict()

        if session is None:
            self._last_track_id = None
            return SMTCState(
                available=True,
                active=False,
                status="standby",
                track=None,
                position=0.0,
                duration=0.0,
            ).to_dict()

        try:
            props = await asyncio.wait_for(
                session.try_get_media_properties_async(), timeout=2.0
            )
            playback_info = session.get_playback_info()
            timeline = session.get_timeline_properties()

            title = (getattr(props, "title", "") or "").strip()
            artist = (getattr(props, "artist", "") or "").strip()
            album = (getattr(props, "album_title", "") or "").strip()

            if not title and not artist:
                return SMTCState(
                    available=True,
                    active=False,
                    status="standby",
                    track=None,
                    position=0.0,
                    duration=0.0,
                    source=source_id,
                ).to_dict()

            status = _map_status(getattr(playback_info, "playback_status", None))
            start_time = _timedelta_to_seconds(getattr(timeline, "start_time", None))
            raw_pos = _timedelta_to_seconds(getattr(timeline, "position", None))
            end_time = _timedelta_to_seconds(getattr(timeline, "end_time", None))
            duration = max(0.0, end_time - start_time)
            adjusted_raw_pos = max(0.0, raw_pos - start_time)

            track_id = f"{artist.lower()}::{title.lower()}"
            last_updated = getattr(timeline, "last_updated_time", None)
            position = self._interpolate_position(
                track_id=track_id,
                raw_pos=adjusted_raw_pos,
                duration=duration,
                status=status,
                last_updated_time=last_updated,
            )

            return SMTCState(
                available=True,
                active=True,
                status=status,
                track={
                    "id": track_id,
                    "title": title,
                    "artist": artist,
                    "album": album,
                },
                position=position,
                duration=duration,
                source=source_id,
            ).to_dict()
        except Exception:
            self._manager = None
            return SMTCState(
                available=True,
                active=False,
                status="standby",
                track=None,
                position=0.0,
                duration=0.0,
            ).to_dict()

    async def send_media_command(self, action: str) -> bool:
        if not SMTC_AVAILABLE:
            return False
        if action not in {"play_pause", "next_track", "prev_track"}:
            return False
        try:
            manager = await self._ensure_manager()
            session, _ = self._find_spotify_session(manager)
            if session is None:
                return False
            if action == "play_pause":
                res = await asyncio.wait_for(
                    session.try_toggle_play_pause_async(), timeout=2.0
                )
            elif action == "next_track":
                res = await asyncio.wait_for(
                    session.try_skip_next_async(), timeout=2.0
                )
            else:
                res = await asyncio.wait_for(
                    session.try_skip_previous_async(), timeout=2.0
                )
            return bool(res)
        except Exception:
            self._manager = None
            return False


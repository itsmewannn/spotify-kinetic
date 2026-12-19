from __future__ import annotations

import hashlib
import re
from collections import OrderedDict
from typing import Any

import httpx

SCENES = [
    "single", "grid", "book", "keycap", "brutalist", "marquee", "stack",
    "broadsheet", "receipt", "tunnel", "splitclash", "elastic", "orbital",
    "splitflap", "redact", "stamp", "a24", "rsvp", "slitscan",
    "cinema", "speed", "radar", "wave",
]

VIBE_PROFILES: dict[str, dict[str, Any]] = {
    "hype": {
        "profile": "hype",
        "label": "HYPE / KINETIC",
        "speed_scale": 0.82,
        "scenes": [
            "single", "brutalist", "speed", "grid", "marquee",
            "stack", "splitclash", "keycap", "radar", "tunnel",
            "elastic", "rsvp", "stamp",
        ],
    },
    "sad": {
        "profile": "sad",
        "label": "SAD / CINEMATIC",
        "speed_scale": 1.48,
        "scenes": [
            "cinema", "book", "wave", "orbital", "broadsheet", "receipt", "a24",
        ],
    },
    "chill": {
        "profile": "chill",
        "label": "CHILL / LATE-NIGHT",
        "speed_scale": 1.12,
        "scenes": [
            "cinema", "book", "splitflap", "orbital", "keycap",
            "receipt", "radar", "wave", "slitscan", "redact",
        ],
    },
}

# Semantic visual asset triggers (word-boundary matched)
ASSET_KEYWORDS: dict[str, tuple[str, ...]] = {
    "fire": (
        "fire", "burn", "burning", "burned", "flame", "flames", "hot", "hell",
        "lit", "ash", "ashes", "smoke", "spark", "sparks", "blaze", "heat",
    ),
    "drive": (
        "car", "cars", "drive", "driving", "drove", "road", "speed", "fast",
        "highway", "ride", "riding", "whip", "night", "street", "streets",
        "cruise", "lane", "wheels", "engine",
    ),
    "rain": (
        "rain", "raining", "tears", "tear", "cry", "crying", "cold", "storm",
        "drown", "drowning", "blue", "alone", "sad", "lonely", "pour", "thunder",
    ),
    "heart": (
        "heart", "love", "beat", "kiss", "feel", "feeling", "soul", "broken",
        "hurt", "hurting", "pulse", "chest", "ache", "bleed",
    ),
    "time": (
        "time", "clock", "wait", "waiting", "late", "hour", "hours", "forever",
        "second", "seconds", "midnight", "minute", "tick", "tock",
    ),
    "sky": (
        "star", "stars", "moon", "sky", "fly", "flying", "high", "space",
        "cloud", "clouds", "heaven", "dream", "dreams", "galaxy", "orbit", "horizon",
    ),
    "money": (
        "money", "cash", "rich", "gold", "flex", "paid", "bank", "million",
        "billion", "dollar", "dollars", "racks", "bands", "wealth", "diamond",
    ),
}

_ASSET_PATTERNS: dict[str, re.Pattern[str]] = {
    name: re.compile(r"\b(?:" + "|".join(re.escape(w) for w in words) + r")\b", re.IGNORECASE)
    for name, words in ASSET_KEYWORDS.items()
}

_TRIGGER_AFFINITY: dict[str, list[str]] = {
    "fire": ["single", "brutalist", "marquee", "stamp", "speed"],
    "drive": ["speed", "tunnel", "radar", "splitflap"],
    "rain": ["cinema", "book", "wave", "receipt"],
    "heart": ["wave", "cinema", "book", "orbital"],
    "time": ["radar", "splitflap", "receipt", "orbital"],
    "sky": ["orbital", "book", "cinema", "a24"],
    "money": ["brutalist", "single", "grid", "stamp"],
}

_SAD_WORDS = re.compile(
    r"\b(?:rain|tears|tear|cry|crying|sad|alone|lonely|broken|hurt|hurting|miss|missing|"
    r"pain|cold|gone|empty|sorry|goodbye|die|dying|dead|drown|bleed|ache|fade|lost|"
    r"regret|shadow|heartbreak|leave|left|never|fall|falling|dark|darkness)\b",
    re.IGNORECASE,
)
_HYPE_WORDS = re.compile(
    r"\b(?:fire|burn|lit|flex|cash|money|rich|paid|fast|speed|whip|go|run|jump|bang|"
    r"kill|slay|boss|king|queen|win|winning|top|loud|rage|savage|beast|gas|turnt|"
    r"stack|bands|racks|million|gold|hype|slam|strike|power|heavy|stop|unstoppable)\b",
    re.IGNORECASE,
)
_CHILL_WORDS = re.compile(
    r"\b(?:night|midnight|drive|cruise|road|highway|dream|dreams|moon|stars|star|sky|"
    r"slow|soft|vibing|vibe|chill|float|breeze|glow|smoke|neon|hotel|ocean|wave|"
    r"late|forever|hold|stay|close|touch|warm|summer|sunset|lights|city)\b",
    re.IGNORECASE,
)

STOPWORDS = {
    "the", "and", "for", "with", "that", "this", "from", "into", "your",
    "you", "are", "was", "were", "have", "has", "not", "but", "all",
    "can", "out", "now", "just", "like", "then", "than", "when", "what",
    "will", "they", "them", "our", "one", "two", "its", "too", "off",
}

_TS_RE = re.compile(r"\[(\d{1,3}):(\d{2})(?:\.(\d{1,3}))?\]")
_OFFSET_RE = re.compile(r"^\[offset:\s*([+-]?\d+)\s*\]$", re.IGNORECASE)
_META_RE = re.compile(r"^\[[a-zA-Z]+:.*\]$")
_TITLE_NOISE_RE = re.compile(
    r"\s*[\(\[]\s*(?:feat\.?|ft\.?|remaster(?:ed)?|official|explicit|clean|audio|video|version|edit|radio|live|deluxe|bonus)[^\)\]]*[\)\]]",
    re.IGNORECASE,
)
_DASH_NOISE_RE = re.compile(
    r"\s*-\s*(?:remaster(?:ed)?|\d{4}\s*remaster|radio\s*edit|single\s*version|album\s*version|live.*|acoustic.*|instrumental.*)$",
    re.IGNORECASE,
)

_LYRICS_CACHE: OrderedDict[tuple[str, str], dict[str, Any]] = OrderedDict()
_MAX_CACHE_SIZE = 64

_HTTP_HEADERS = {"User-Agent": "KineticLyricVisualizer/1.0 (local-desktop)"}
_HTTP_TIMEOUT = httpx.Timeout(6.0, connect=3.0)


def _clean_word(word: str) -> str:
    return re.sub(r"[^a-zA-Z0-9']", "", word)


def _pick_keyword(words: list[str]) -> str:
    candidates: list[str] = []
    for raw in words:
        cleaned = re.sub(r"[^a-zA-Z0-9]", "", raw)
        if not cleaned:
            continue
        if cleaned.lower() not in STOPWORDS:
            candidates.append(cleaned)
    if not candidates:
        candidates = [re.sub(r"[^a-zA-Z0-9]", "", w) for w in words if re.sub(r"[^a-zA-Z0-9]", "", w)]
    if not candidates:
        return (words[0] if words else "SOUND").upper()
    best = max(candidates, key=lambda c: len(c))
    return best.upper()


def subdivide_line_words(text: str, line_start: float, next_start: float) -> list[dict[str, Any]]:
    raw_words = [w for w in text.split() if w.strip()]
    if not raw_words:
        return []

    raw_span = max(0.6, next_start - line_start)
    sing_span = min(raw_span * 0.94, max(1.6, len(text) * 0.13 + 0.7))
    sing_span = min(sing_span, raw_span)

    weights: list[float] = []
    for w in raw_words:
        alnum_len = len(re.sub(r"[^a-zA-Z0-9]", "", w))
        weight = float(max(alnum_len, 1))
        if w.endswith((",", ";", ":")):
            weight += 0.6
        elif w.endswith((".", "!", "?")):
            weight += 1.0
        weights.append(weight)

    total_weight = sum(weights) or float(len(raw_words))

    # Pick 1-2 accent words per line (longest content word + optional punch ending)
    scored = []
    for idx, w in enumerate(raw_words):
        cleaned = _clean_word(w).lower()
        is_stop = cleaned in STOPWORDS or len(cleaned) <= 2
        scored.append((0 if is_stop else 1, len(cleaned), idx))
    scored.sort(reverse=True)
    accent_indices: set[int] = {scored[0][2]}
    if len(raw_words) >= 4:
        last_idx = len(raw_words) - 1
        if last_idx != scored[0][2]:
            accent_indices.add(last_idx)

    words_out: list[dict[str, Any]] = []
    cursor = line_start
    for idx, (w, weight) in enumerate(zip(raw_words, weights)):
        dur = sing_span * (weight / total_weight)
        w_start = cursor
        w_end = cursor + dur
        words_out.append(
            {
                "text": w,
                "clean": _clean_word(w) or w,
                "start": round(w_start, 3),
                "end": round(w_end, 3),
                "accent": idx in accent_indices,
            }
        )
        cursor = w_end

    return words_out


def parse_lrc(lrc_text: str, total_duration: float = 0.0) -> list[dict[str, Any]]:
    if not lrc_text or not lrc_text.strip():
        return []

    offset_sec = 0.0
    entries: list[tuple[float, str]] = []

    for raw_line in lrc_text.splitlines():
        line = raw_line.strip()
        if not line:
            continue

        offset_match = _OFFSET_RE.match(line)
        if offset_match:
            try:
                offset_sec = int(offset_match.group(1)) / 1000.0
            except ValueError:
                pass
            continue

        matches = list(_TS_RE.finditer(line))
        if not matches:
            if _META_RE.match(line):
                continue
            continue

        lyric_text = _TS_RE.sub("", line).strip()
        for m in matches:
            mins = int(m.group(1))
            secs = int(m.group(2))
            frac_str = m.group(3) or "0"
            if len(frac_str) == 1:
                frac = int(frac_str) / 10.0
            elif len(frac_str) == 2:
                frac = int(frac_str) / 100.0
            else:
                frac = int(frac_str[:3]) / 1000.0
            ts = max(0.0, mins * 60.0 + secs + frac + offset_sec)
            entries.append((ts, lyric_text))

    if not entries:
        return []

    entries.sort(key=lambda item: item[0])

    # Build display lines using empty entries purely as end-boundary markers
    lines_out: list[dict[str, Any]] = []
    for idx, (ts, text) in enumerate(entries):
        if not text:
            continue
        if idx + 1 < len(entries):
            next_ts = entries[idx + 1][0]
            if next_ts <= ts + 0.15:
                next_ts = ts + 2.8
        elif total_duration > ts + 0.5:
            next_ts = total_duration
        else:
            next_ts = ts + 4.0

        words = subdivide_line_words(text, ts, next_ts)
        if not words:
            continue

        lines_out.append(
            {
                "index": len(lines_out),
                "text": text,
                "start": round(ts, 3),
                "end": round(next_ts, 3),
                "keyword": _pick_keyword([w["text"] for w in words]),
                "words": words,
                "scene": SCENES[0],
            }
        )

    return lines_out


def detect_line_asset(text: str) -> str | None:
    if not text:
        return None
    best_name: str | None = None
    best_hits = 0
    for name, pat in _ASSET_PATTERNS.items():
        hits = len(pat.findall(text))
        if hits > best_hits:
            best_hits = hits
            best_name = name
    return best_name


def analyze_song_vibe(
    lines: list[dict[str, Any]],
    title: str = "",
    artist: str = "",
) -> dict[str, Any]:
    if not lines:
        p = VIBE_PROFILES["chill"]
        return {
            "profile": "chill",
            "label": p["label"],
            "avg_wps": 2.0,
            "speed_scale": p["speed_scale"],
            "dominant_theme": None,
        }

    wps_values: list[float] = []
    theme_counts: dict[str, int] = {}
    full_text_parts: list[str] = []

    for line in lines:
        dur = max(0.8, min(8.0, float(line["end"]) - float(line["start"])))
        wcount = len(line.get("words") or line.get("text", "").split())
        wps = round(wcount / dur, 2)
        line["wps"] = wps
        wps_values.append(wps)
        txt = line.get("text", "")
        full_text_parts.append(txt)
        trig = detect_line_asset(txt)
        if trig:
            theme_counts[trig] = theme_counts.get(trig, 0) + 1

    wps_values.sort()
    mid = len(wps_values) // 2
    avg_wps = round(
        (wps_values[mid] + wps_values[mid - 1]) / 2.0
        if len(wps_values) % 2 == 0 and len(wps_values) > 1
        else wps_values[mid],
        2,
    )

    full_text = " ".join(full_text_parts)
    meta_text = f"{title} {artist}"

    sad_score = len(_SAD_WORDS.findall(full_text)) + 3 * len(_SAD_WORDS.findall(meta_text))
    hype_score = len(_HYPE_WORDS.findall(full_text)) + 3 * len(_HYPE_WORDS.findall(meta_text))
    chill_score = len(_CHILL_WORDS.findall(full_text)) + 3 * len(_CHILL_WORDS.findall(meta_text))

    # Tempo weighting from Words Per Second
    if avg_wps >= 2.65:
        hype_score += 5
    elif avg_wps <= 1.75:
        sad_score += 4
        chill_score += 2
    else:
        chill_score += 3

    if sad_score >= hype_score and sad_score >= chill_score and avg_wps < 2.85:
        profile = "sad"
    elif hype_score >= chill_score or avg_wps >= 2.95:
        profile = "hype"
    else:
        profile = "chill"

    dominant_theme = max(theme_counts, key=lambda k: theme_counts[k]) if theme_counts else None
    spec = VIBE_PROFILES[profile]
    return {
        "profile": profile,
        "label": spec["label"],
        "avg_wps": avg_wps,
        "speed_scale": spec["speed_scale"],
        "dominant_theme": dominant_theme,
    }


def _deterministic_shuffle(items: list[str], seed: bytes, salt: int) -> list[str]:
    pool = list(items)
    for idx in range(len(pool) - 1, 0, -1):
        swap_idx = seed[(idx + salt) % len(seed)] % (idx + 1)
        pool[idx], pool[swap_idx] = pool[swap_idx], pool[idx]
    return pool


def assign_choreography(
    lines: list[dict[str, Any]],
    track_id: str,
    title: str = "",
    artist: str = "",
    ordered_demo: bool = False,
    force_vibe: str | None = None,
) -> dict[str, Any]:
    if not lines:
        p = VIBE_PROFILES[force_vibe if force_vibe in VIBE_PROFILES else "chill"]
        return {
            "profile": p["profile"],
            "label": p["label"],
            "avg_wps": 2.0,
            "speed_scale": p["speed_scale"],
            "dominant_theme": None,
        }

    vibe = analyze_song_vibe(lines, title=title, artist=artist)
    if force_vibe in VIBE_PROFILES:
        spec = VIBE_PROFILES[force_vibe]
        vibe = {
            "profile": spec["profile"],
            "label": spec["label"],
            "avg_wps": vibe["avg_wps"],
            "speed_scale": spec["speed_scale"],
            "dominant_theme": vibe["dominant_theme"],
        }

    profile = vibe["profile"]
    locked_pool = VIBE_PROFILES[profile]["scenes"]
    ambient_fallback = {
        "sad": ("rain", "heart"),
        "chill": ("sky", "drive", "time"),
        "hype": (),
    }[profile]

    # Attach semantic asset triggers and vibe metadata to every line
    for i, line in enumerate(lines):
        trig = detect_line_asset(line.get("text", ""))
        if trig is None and ambient_fallback and i % 3 == 1:
            trig = ambient_fallback[(i // 3) % len(ambient_fallback)]
        line["assetTrigger"] = trig
        line["vibe"] = profile

    if ordered_demo:
        showcase_order = [
            "speed", "cinema", "radar", "wave", "single", "book",
            "brutalist", "keycap", "splitflap", "orbital", "broadsheet",
            "receipt", "marquee", "stack", "splitclash", "elastic",
        ]
        for i, line in enumerate(lines):
            line["scene"] = showcase_order[i % len(showcase_order)]
        return vibe

    digest = hashlib.md5(track_id.encode("utf-8", errors="ignore")).digest()
    shuffled = _deterministic_shuffle(locked_pool, digest, 3)
    cursor = 0
    prev_scene: str | None = None

    for line in lines:
        trig = line.get("assetTrigger")
        chosen: str | None = None
        if trig and trig in _TRIGGER_AFFINITY:
            for preferred in _TRIGGER_AFFINITY[trig]:
                if preferred in locked_pool and preferred != prev_scene:
                    chosen = preferred
                    break
        if chosen is None:
            for _ in range(len(shuffled)):
                cand = shuffled[cursor % len(shuffled)]
                cursor += 1
                if cand != prev_scene:
                    chosen = cand
                    break
        if chosen is None:
            chosen = shuffled[0]
        line["scene"] = chosen
        prev_scene = chosen

    return vibe


def _clean_title_for_search(title: str) -> str:
    cleaned = _TITLE_NOISE_RE.sub("", title)
    cleaned = _DASH_NOISE_RE.sub("", cleaned)
    return " ".join(cleaned.split()).strip() or title.strip()


def _pick_best_search_match(
    results: list[dict[str, Any]],
    title: str,
    artist: str,
    duration: float,
) -> dict[str, Any] | None:
    if not results:
        return None

    target_title = _clean_title_for_search(title).lower()
    target_artist = artist.lower().strip()

    def score(item: dict[str, Any]) -> tuple[int, int, float]:
        has_synced = 1 if item.get("syncedLyrics") else 0
        item_title = (item.get("trackName") or "").lower()
        item_artist = (item.get("artistName") or "").lower()
        match_points = 0
        if target_artist and (target_artist in item_artist or item_artist in target_artist):
            match_points += 2
        if target_title and (target_title in item_title or item_title in target_title):
            match_points += 2
        item_dur = float(item.get("duration") or 0.0)
        if duration > 0 and item_dur > 0:
            dur_diff = abs(item_dur - duration)
            if dur_diff <= 6.0:
                match_points += 2
            dur_penalty = -dur_diff
        else:
            dur_penalty = 0.0
        return (has_synced, match_points, dur_penalty)

    ranked = sorted(results, key=score, reverse=True)
    return ranked[0]


async def fetch_lyrics(
    title: str,
    artist: str,
    album: str = "",
    duration: float = 0.0,
) -> dict[str, Any]:
    cache_key = (artist.lower().strip(), title.lower().strip())
    if cache_key in _LYRICS_CACHE:
        _LYRICS_CACHE.move_to_end(cache_key)
        return _LYRICS_CACHE[cache_key]

    track_id = f"{artist.strip().lower()}::{title.strip().lower()}"
    result: dict[str, Any] = {"status": "none", "lines": [], "plain_lyrics": None}

    try:
        async with httpx.AsyncClient(timeout=_HTTP_TIMEOUT, headers=_HTTP_HEADERS) as client:
            payload: dict[str, Any] | None = None

            params: dict[str, Any] = {
                "track_name": title.strip(),
                "artist_name": artist.strip(),
            }
            if album.strip():
                params["album_name"] = album.strip()
            if duration > 0:
                params["duration"] = int(round(duration))

            resp = await client.get("https://lrclib.net/api/get", params=params)
            if resp.status_code == 200:
                data = resp.json()
                if isinstance(data, dict) and data.get("syncedLyrics"):
                    payload = data
                elif isinstance(data, dict) and data.get("plainLyrics"):
                    payload = data

            # Fallback to search when exact match misses or lacks syncedLyrics
            if payload is None or not payload.get("syncedLyrics"):
                cleaned_title = _clean_title_for_search(title)
                query = f"{artist.strip()} {cleaned_title}".strip()
                search_resp = await client.get(
                    "https://lrclib.net/api/search", params={"q": query}
                )
                if search_resp.status_code == 200:
                    candidates = search_resp.json()
                    if isinstance(candidates, list) and candidates:
                        best = _pick_best_search_match(
                            candidates, title, artist, duration
                        )
                        if best and (best.get("syncedLyrics") or payload is None):
                            payload = best

            if payload:
                synced_raw = payload.get("syncedLyrics") or ""
                plain_raw = payload.get("plainLyrics") or None
                if synced_raw.strip():
                    lines = parse_lrc(synced_raw, total_duration=duration)
                    if lines:
                        vibe = assign_choreography(
                            lines,
                            track_id=track_id,
                            title=title,
                            artist=artist,
                            ordered_demo=False,
                        )
                        result = {
                            "status": "synced",
                            "lines": lines,
                            "plain_lyrics": plain_raw,
                            "vibe": vibe,
                        }
                    elif plain_raw:
                        result = {
                            "status": "plain",
                            "lines": [],
                            "plain_lyrics": plain_raw,
                        }
                elif plain_raw:
                    result = {
                        "status": "plain",
                        "lines": [],
                        "plain_lyrics": plain_raw,
                    }
    except Exception:
        result = {"status": "none", "lines": [], "plain_lyrics": None}

    _LYRICS_CACHE[cache_key] = result
    if len(_LYRICS_CACHE) > _MAX_CACHE_SIZE:
        _LYRICS_CACHE.popitem(last=False)
    return result


DEMO_LRC = """
[00:00.40]DRIVE FAST ON THE HIGHWAY NIGHT
[00:03.40]COLD RAIN FALLING ON MY TEARS
[00:06.40]WAIT FOR MIDNIGHT ON THE CLOCK
[00:09.40]MY HEART STILL FEELS THE BEAT
[00:12.40]BURN BRIGHT THROUGH FIRE AND SMOKE
[00:15.40]STARS FLY HIGH ACROSS THE SKY
[00:18.40]COUNTING GOLD CASH AND MILLIONS
[00:21.40]STRIKE DOWN THE HEAVY KEY
[00:24.40]FLIGHT DEPARTURE LATE AT NIGHT
[00:27.40]ORBIT MOONLIGHT THROUGH THE CLOUDS
[00:30.40]BREAKING NEWS IN MONOCHROME
[00:33.40]TOTAL RECEIPT PRINTED ON TIME
[00:36.40]UNSTOPPABLE FLAME IN MOTION NOW
[00:39.40]BUILD THE STACK UP HIGH
[00:42.40]STORM SHATTERED BLUE AND ALONE
[00:45.40]STRETCH ARCHITECTURE TO SNAP
[00:48.00]
""".strip()


def get_demo_payload(vibe_override: str | None = None) -> dict[str, Any]:
    duration = 48.0
    lines = parse_lrc(DEMO_LRC, total_duration=duration)
    if vibe_override in VIBE_PROFILES:
        vibe = assign_choreography(
            lines,
            track_id="kinetic archive::midnight signal",
            title="MIDNIGHT SIGNAL",
            artist="KINETIC ARCHIVE",
            ordered_demo=False,
            force_vibe=vibe_override,
        )
    else:
        vibe = assign_choreography(
            lines,
            track_id="kinetic archive::midnight signal",
            title="MIDNIGHT SIGNAL",
            artist="KINETIC ARCHIVE",
            ordered_demo=True,
            force_vibe="hype",
        )
        vibe["label"] = "DEMO / SHOWCASE"
    return {
        "track": {
            "id": "kinetic archive::midnight signal",
            "title": "MIDNIGHT SIGNAL",
            "artist": "KINETIC ARCHIVE",
            "album": "SWISS PRESS VOL. 02",
        },
        "duration": duration,
        "lyrics": {
            "status": "synced",
            "lines": lines,
            "plain_lyrics": "\n".join(line["text"] for line in lines),
            "vibe": vibe,
        },
    }

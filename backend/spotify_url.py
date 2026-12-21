from __future__ import annotations

import html
import re
from typing import Any
from urllib.parse import urlsplit

import httpx

_INVISIBLE_CHARS_RE = re.compile(r"[\u200b\u200c\u200d\ufeff\u2060\u00a0]")
_EXTRACT_URL_RE = re.compile(
    r"(https?://(?:open\.spotify\.com|spotify\.link|spoti\.fi)/\S+|spotify:track:[A-Za-z0-9]+)",
    re.IGNORECASE,
)
_SPOTIFY_TRACK_ID_RE = re.compile(r"^[A-Za-z0-9]{22}$")
_SPOTIFY_URI_RE = re.compile(r"^spotify:track:([A-Za-z0-9]+)$", re.IGNORECASE)
_SPOTIFY_LOCALE_RE = re.compile(r"^intl-[a-z]{2}(?:-[a-z0-9]+)?$", re.IGNORECASE)

_MUSICIAN_DESC_RE = re.compile(
    r'<meta[^>]+name=["\']music:musician_description["\'][^>]+content=["\']([^"\']+)["\']',
    re.IGNORECASE,
)
_MUSICIAN_DESC_ALT_RE = re.compile(
    r'<meta[^>]+content=["\']([^"\']+)["\'][^>]+name=["\']music:musician_description["\']',
    re.IGNORECASE,
)
_MUSIC_DURATION_RE = re.compile(
    r'<meta[^>]+name=["\']music:duration["\'][^>]+content=["\'](\d+)["\']',
    re.IGNORECASE,
)
_OG_TITLE_RE = re.compile(
    r'<meta[^>]+property=["\']og:title["\'][^>]+content=["\']([^"\']+)["\']',
    re.IGNORECASE,
)
_OG_TITLE_ALT_RE = re.compile(
    r'<meta[^>]+content=["\']([^"\']+)["\'][^>]+property=["\']og:title["\']',
    re.IGNORECASE,
)
_OG_DESC_RE = re.compile(
    r'<meta[^>]+property=["\']og:description["\'][^>]+content=["\']([^"\']+)["\']',
    re.IGNORECASE,
)
_OG_DESC_ALT_RE = re.compile(
    r'<meta[^>]+content=["\']([^"\']+)["\'][^>]+property=["\']og:description["\']',
    re.IGNORECASE,
)
_HTML_TITLE_RE = re.compile(r"<title[^>]*>(.*?)</title>", re.IGNORECASE | re.DOTALL)
_TITLE_BY_ARTIST_RE = re.compile(
    r"^(?P<title>.+?)\s*-\s*(?:song|single|track)(?:,\s*lyrics,)?(?:\s+and\s+(?:lyrics|music\s+video))?\s+by\s+(?P<artist>.+?)\s*\|\s*Spotify$",
    re.IGNORECASE,
)
_MUSIC_DESC_RE = re.compile(
    r"^(?P<artist>.+?)\s*(?:\u00b7|\xb7|\|)\s*(?:(?P<middle>.+?)\s*(?:\u00b7|\xb7|\|)\s*)?.*$",
)

_HTTP_HEADERS = {
    "User-Agent": "Mozilla/5.0 (compatible; KineticLyricVisualizer/1.0)",
    "Accept-Language": "en-US,en;q=0.9",
}
_HTTP_TIMEOUT = httpx.Timeout(10.0, connect=5.0)


class SpotifyUrlError(ValueError):
    """Raised when a pasted or CLI Spotify URL is invalid or cannot be resolved."""


def sanitize_pasted_url(raw: str) -> str:
    """Clean pasted terminal URLs (quotes, whitespace, CRLF, zero-width chars, share text)."""
    if raw is None:
        return ""

    text = _INVISIBLE_CHARS_RE.sub("", str(raw))
    text = text.replace("\r", " ").replace("\n", " ").replace("\t", " ").strip()
    if not text:
        return ""

    # Strip matching surrounding quotes or angle brackets repeatedly
    for _ in range(3):
        if len(text) >= 2 and (
            (text[0] == '"' and text[-1] == '"')
            or (text[0] == "'" and text[-1] == "'")
            or (text[0] == "<" and text[-1] == ">")
            or (text[0] == "\u201c" and text[-1] == "\u201d")
            or (text[0] == "\u2018" and text[-1] == "\u2019")
        ):
            text = text[1:-1].strip()
        else:
            break

    # If the user pasted extra share text (e.g. "Listen to ... https://open.spotify.com/..."),
    # pull out the first Spotify URL/URI token.
    match = _EXTRACT_URL_RE.search(text)
    if match:
        candidate = match.group(1).strip().rstrip(".,;)>]\"'")
        return candidate

    return text


def parse_spotify_track_url(raw: str) -> dict[str, Any]:
    """Validate and parse a Spotify track URL, URI, or shortlink."""
    cleaned = sanitize_pasted_url(raw)
    if not cleaned:
        raise SpotifyUrlError(
            "Link kosong. Paste link lagu Spotify seperti: "
            "https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT"
        )

    uri_match = _SPOTIFY_URI_RE.match(cleaned)
    if uri_match:
        track_id = uri_match.group(1)
        if not _SPOTIFY_TRACK_ID_RE.match(track_id):
            raise SpotifyUrlError(
                f"ID lagu di URI Spotify tidak valid ('{track_id}'). "
                "Pastikan ID terdiri dari 22 karakter huruf/angka."
            )
        return {
            "track_id": track_id,
            "canonical_url": f"https://open.spotify.com/track/{track_id}",
            "is_shortlink": False,
        }

    # Handle URL pasted without scheme (e.g. "open.spotify.com/track/...")
    if cleaned.lower().startswith(("open.spotify.com/", "spotify.link/", "spoti.fi/")):
        cleaned = "https://" + cleaned

    parts = urlsplit(cleaned)
    host = (parts.netloc or "").lower()
    if ":" in host:
        host = host.split(":", 1)[0]

    if parts.scheme.lower() not in {"http", "https"}:
        raise SpotifyUrlError(
            "Format link tidak dikenali. Gunakan link Spotify track (https://open.spotify.com/track/... "
            "atau spotify:track:...)."
        )

    if host in {"spotify.link", "spoti.fi"}:
        if not parts.path.strip("/"):
            raise SpotifyUrlError("Shortlink Spotify tidak lengkap.")
        return {
            "is_shortlink": True,
            "raw_url": cleaned,
        }

    if host != "open.spotify.com":
        raise SpotifyUrlError(
            f"Bukan link Spotify ('{host or cleaned}'). "
            "Gunakan link lagu dari https://open.spotify.com/track/..."
        )

    segments = [seg for seg in parts.path.split("/") if seg]
    if segments and _SPOTIFY_LOCALE_RE.match(segments[0]):
        segments = segments[1:]

    if len(segments) < 2:
        raise SpotifyUrlError(
            "Link Spotify tidak lengkap (kemungkinan terpotong karena karakter '&' tanpa tanda kutip). "
            'Apit link dengan tanda kutip: --url "https://open.spotify.com/track/..."'
        )

    kind, item_id = segments[0].lower(), segments[1]
    if kind != "track":
        raise SpotifyUrlError(
            f"Link ini adalah Spotify '{kind}', bukan lagu ('track'). "
            "Salin link dari satu lagu (Share -> Copy Song Link)."
        )

    if not _SPOTIFY_TRACK_ID_RE.match(item_id):
        raise SpotifyUrlError(
            f"ID lagu Spotify tidak valid ('{item_id}'). "
            "Pastikan link tidak terpotong saat di-paste."
        )

    return {
        "track_id": item_id,
        "canonical_url": f"https://open.spotify.com/track/{item_id}",
        "is_shortlink": False,
    }


def _extract_meta(html_text: str, primary: re.Pattern[str], alt: re.Pattern[str]) -> str:
    m = primary.search(html_text) or alt.search(html_text)
    return html.unescape(m.group(1)).strip() if m else ""


def _parse_spotify_html_metadata(html_text: str) -> tuple[str, str, float]:
    title = ""
    artist = ""
    duration = 0.0

    og_title = _extract_meta(html_text, _OG_TITLE_RE, _OG_TITLE_ALT_RE)
    musician_desc = _extract_meta(html_text, _MUSICIAN_DESC_RE, _MUSICIAN_DESC_ALT_RE)
    og_desc = _extract_meta(html_text, _OG_DESC_RE, _OG_DESC_ALT_RE)

    if og_title:
        title = og_title

    if musician_desc:
        artist = musician_desc

    dur_match = _MUSIC_DURATION_RE.search(html_text)
    if dur_match:
        try:
            duration = float(dur_match.group(1))
        except ValueError:
            duration = 0.0

    if not artist and og_desc:
        # Common format: "Rick Astley · Whenever You Need Somebody · Song · 1987"
        desc_parts = [p.strip() for p in re.split(r"\s*(?:\u00b7|\xb7)\s*", og_desc) if p.strip()]
        if desc_parts:
            candidate_artist = desc_parts[0]
            if candidate_artist.lower() not in {"listen to", "song"} and "on spotify" not in candidate_artist.lower():
                artist = candidate_artist

    if not title or not artist:
        tm = _HTML_TITLE_RE.search(html_text)
        if tm:
            raw_title = " ".join(html.unescape(tm.group(1)).split()).strip()
            bm = _TITLE_BY_ARTIST_RE.match(raw_title)
            if bm:
                title = title or bm.group("title").strip()
                artist = artist or bm.group("artist").strip()

    if not artist and og_desc:
        m = _MUSIC_DESC_RE.match(og_desc)
        if m:
            cand = m.group("artist").strip()
            if cand and "spotify" not in cand.lower():
                artist = cand

    return title, artist, duration


async def resolve_spotify_track_url(raw: str) -> dict[str, Any]:
    """Resolve a Spotify track URL/URI/shortlink to title + artist with zero API keys."""
    parsed = parse_spotify_track_url(raw)

    try:
        async with httpx.AsyncClient(
            timeout=_HTTP_TIMEOUT,
            headers=_HTTP_HEADERS,
            follow_redirects=True,
        ) as client:
            if parsed.get("is_shortlink"):
                resp = await client.get(parsed["raw_url"])
                final_url = str(resp.url)
                parsed = parse_spotify_track_url(final_url)

            track_id = parsed["track_id"]
            canonical_url = parsed["canonical_url"]

            oembed_title = ""
            try:
                oembed_resp = await client.get(
                    "https://open.spotify.com/oembed",
                    params={"url": canonical_url},
                )
                if oembed_resp.status_code == 200:
                    data = oembed_resp.json()
                    if isinstance(data, dict) and data.get("title"):
                        oembed_title = str(data["title"]).strip()
            except httpx.HTTPError:
                pass

            page_title = ""
            page_artist = ""
            page_duration = 0.0
            page_status = 0
            try:
                page_resp = await client.get(canonical_url)
                page_status = page_resp.status_code
                if page_resp.status_code == 200:
                    page_title, page_artist, page_duration = _parse_spotify_html_metadata(page_resp.text)
            except httpx.HTTPError:
                pass
    except SpotifyUrlError:
        raise
    except httpx.HTTPError as exc:
        raise SpotifyUrlError(
            f"Gagal terhubung ke Spotify ({exc}). Cek koneksi internet kamu lalu coba lagi."
        ) from exc

    title = oembed_title or page_title
    artist = page_artist

    if not title:
        if page_status == 404:
            raise SpotifyUrlError("Lagu Spotify tidak ditemukan (404). Pastikan link masih aktif.")
        raise SpotifyUrlError(
            "Tidak dapat mengambil judul lagu dari link Spotify tersebut "
            f"(HTTP {page_status or 'error'}). Coba link lagu lain atau gunakan Spotify Desktop langsung."
        )

    return {
        "id": f"url::{track_id}",
        "spotify_id": track_id,
        "title": title,
        "artist": artist,
        "album": "",
        "duration": page_duration,
        "canonical_url": canonical_url,
    }

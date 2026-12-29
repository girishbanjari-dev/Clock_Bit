"""AutoMix AI — Synchronized Lyrics Service.

Integrates with LRCLIB (open-source lyrics API at https://lrclib.net) and local .lrc files
to fetch, parse, and synchronize timed lyrics for audio playback with word-level karaoke support.
"""

import os
import re
from typing import Any, TYPE_CHECKING
import requests

try:
    import yaml
except ImportError:
    yaml = None

if TYPE_CHECKING:
    from sqlalchemy.orm import Session
    from app.database.models import Track, TrackLyric

LRCLIB_BASE_URL = "https://lrclib.net/api"
USER_AGENT = "AutoMixAI/1.0"
REQUEST_TIMEOUT = 3.5
# Search results whose length differs more than this are a different recording
MAX_DURATION_DRIFT_SECONDS = 10.0


class LyricsProviderUnavailable(Exception):
    """LRCLIB could not be reached, so whether lyrics exist is unknown."""


def _pick_best_result(results: list[dict[str, Any]], duration: float | None) -> dict[str, Any] | None:
    """Choose the search result closest to this recording, preferring synced lyrics."""

    def drift(result: dict[str, Any]) -> float:
        if not duration or not result.get("duration"):
            return 0.0
        return abs(float(result["duration"]) - duration)

    matching = [r for r in results if drift(r) <= MAX_DURATION_DRIFT_SECONDS]
    if not matching:
        return None
    return min(
        matching,
        key=lambda r: (not r.get("hasWordSync"), not r.get("syncedLyrics"), drift(r)),
    )


def clean_track_title(title: str) -> str:
    """Clean track title by removing audio extensions, numbering prefixes, and video tags."""
    if not title:
        return ""
    # Strip file extensions
    cleaned = re.sub(r"\.(mp3|wav|flac|m4a|aac|ogg)$", "", title, flags=re.IGNORECASE)
    # Strip track numbers e.g. "01 - ", "01. ", "1. "
    cleaned = re.sub(r"^\d+[\s\.\-_]+", "", cleaned)
    # Strip (Official Audio), [Lyrics], etc.
    cleaned = re.sub(
        r"[\(\[](?:official\s*(?:audio|video|music\s*video|lyric\s*video)?|audio|lyrics?|hd|4k|hq|remastered|explicit)[\)\]]",
        "",
        cleaned,
        flags=re.IGNORECASE,
    )
    return cleaned.strip() or title.strip()


def parse_lrclib_lyricsfile(lyricsfile_str: str | None) -> list[dict[str, Any]]:
    """Parse LRCLIB word-level lyricsfile (YAML structure).

    Returns:
        List of dicts: [{"text": str, "time": float, "words": [{"text": str, "time": float}]}]
    """
    if not lyricsfile_str or not yaml:
        return []

    try:
        data = yaml.safe_load(lyricsfile_str)
        if not isinstance(data, dict):
            return []

        parsed_lines: list[dict[str, Any]] = []
        raw_lines = data.get("lines", [])
        if not isinstance(raw_lines, list):
            return []

        for line_obj in raw_lines:
            if not isinstance(line_obj, dict):
                continue
            line_text = str(line_obj.get("text") or "").strip()
            start_ms = float(line_obj.get("start_ms") or 0.0)
            words_list: list[dict[str, Any]] = []

            raw_words = line_obj.get("words", [])
            if isinstance(raw_words, list):
                for w in raw_words:
                    if isinstance(w, dict):
                        w_text = str(w.get("text") or "")
                        w_start = float(w.get("start_ms") or start_ms)
                        words_list.append({
                            "text": w_text,
                            "time": round(w_start / 1000.0, 2),
                        })

            parsed_lines.append({
                "time": round(start_ms / 1000.0, 2),
                "text": line_text,
                "words": words_list,
            })

        parsed_lines.sort(key=lambda item: item["time"])
        return parsed_lines
    except Exception as exc:
        print(f"[LyricsService] parse_lrclib_lyricsfile failed: {exc}")
        return []


def parse_lrc(synced_text: str | None) -> list[dict[str, Any]]:
    """Parse standard .lrc format lyrics into timed lines with multi-timestamp and tag support.

    Pattern: [mm:ss.xx] Lyric string.

    Returns:
        Sorted list of dicts: [{"time": float_seconds, "text": str, "words": []}]
    """
    if not synced_text:
        return []

    lines: list[dict[str, Any]] = []
    ts_pattern = re.compile(r"\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]")
    offset_ms = 0.0

    for raw_line in synced_text.splitlines():
        line = raw_line.strip()
        if not line:
            continue

        # Check metadata offset tag [offset:+500]
        offset_match = re.match(r"\[offset:\s*([+-]?\d+)\]", line, re.IGNORECASE)
        if offset_match:
            try:
                offset_ms = float(offset_match.group(1))
            except Exception:
                pass
            continue

        # Skip other standard metadata headers e.g. [ar:Artist], [ti:Title]
        if re.match(r"\[[a-zA-Z]{2,6}:.*\]", line):
            continue

        timestamps = list(ts_pattern.finditer(line))
        if not timestamps:
            continue

        last_match = timestamps[-1]
        text_content = line[last_match.end():].strip()

        for m in timestamps:
            minutes = int(m.group(1))
            seconds = int(m.group(2))
            fraction_str = m.group(3) or "0"

            if len(fraction_str) == 1:
                fraction_sec = int(fraction_str) / 10.0
            elif len(fraction_str) == 2:
                fraction_sec = int(fraction_str) / 100.0
            else:
                fraction_sec = int(fraction_str[:3]) / 1000.0

            time_val = round(minutes * 60 + seconds + fraction_sec + (offset_ms / 1000.0), 2)
            lines.append({
                "time": max(0.0, time_val),
                "text": text_content,
                "words": [],
            })

    lines.sort(key=lambda item: item["time"])
    return lines


def fetch_lyrics_from_lrclib(
    title: str,
    artist: str | None = None,
    album: str | None = None,
    duration: float | None = None,
) -> dict[str, Any] | None:
    """Fetch lyrics from LRCLIB, trying an exact signature match and then a search.

    Raises:
        LyricsProviderUnavailable: If nothing was found and the search did not complete.
    """
    clean_title = clean_track_title(title)
    if not clean_title:
        return None

    headers = {"User-Agent": USER_AGENT}

    # Step 1: Try exact signature match /api/get
    params: dict[str, Any] = {"track_name": clean_title}
    if artist and artist.lower() not in ("unknown", "unknown artist", "none"):
        params["artist_name"] = artist.strip()
    if album and album.lower() not in ("unknown", "unknown album", "single", "none"):
        params["album_name"] = album.strip()
    if duration and duration > 0:
        params["duration"] = int(round(duration))

    try:
        resp = requests.get(
            f"{LRCLIB_BASE_URL}/get",
            params=params,
            headers=headers,
            timeout=REQUEST_TIMEOUT,
        )
        if resp.status_code == 200:
            data = resp.json()
            if data.get("syncedLyrics") or data.get("plainLyrics") or data.get("instrumental"):
                return {
                    "provider_record_id": data.get("id"),
                    "album": data.get("albumName"),
                    "duration": data.get("duration"),
                    "plain_lyrics": data.get("plainLyrics"),
                    "synced_lyrics": data.get("syncedLyrics"),
                    "lyricsfile": data.get("lyricsfile"),
                    "has_synced": bool(data.get("syncedLyrics")),
                    "has_word_sync": bool(data.get("hasWordSync")),
                    "instrumental": bool(data.get("instrumental", False)),
                    "source": "lrclib",
                }
    except Exception as exc:
        print(f"[LyricsService] /api/get request failed: {exc}")

    # Step 2: Fallback to /api/search with cleaned title and artist
    query_parts = [clean_title]
    if artist and artist.lower() not in ("unknown", "unknown artist", "none"):
        query_parts.append(artist.strip())
    query = " ".join(query_parts).strip()

    try:
        search_resp = requests.get(
            f"{LRCLIB_BASE_URL}/search",
            params={"q": query},
            headers=headers,
            timeout=REQUEST_TIMEOUT,
        )
        if search_resp.status_code == 200:
            results = search_resp.json()
            best = _pick_best_result(results, duration) if isinstance(results, list) else None
            if best:
                return {
                    "provider_record_id": best.get("id"),
                    "album": best.get("albumName"),
                    "duration": best.get("duration"),
                    "plain_lyrics": best.get("plainLyrics"),
                    "synced_lyrics": best.get("syncedLyrics"),
                    "lyricsfile": best.get("lyricsfile"),
                    "has_synced": bool(best.get("syncedLyrics")),
                    "has_word_sync": bool(best.get("hasWordSync")),
                    "instrumental": bool(best.get("instrumental", False)),
                    "source": "lrclib",
                }
            return None
    except Exception as exc:
        print(f"[LyricsService] /api/search request failed: {exc}")
        raise LyricsProviderUnavailable(str(exc)) from exc

    raise LyricsProviderUnavailable(f"LRCLIB search returned HTTP {search_resp.status_code}")


def search_lrclib_query(query: str) -> list[dict[str, Any]]:
    """Search LRCLIB for any query string."""
    headers = {"User-Agent": USER_AGENT}
    try:
        resp = requests.get(
            f"{LRCLIB_BASE_URL}/search",
            params={"q": query},
            headers=headers,
            timeout=REQUEST_TIMEOUT,
        )
        if resp.status_code == 200:
            results = resp.json()
            if isinstance(results, list):
                return results[:12]
    except Exception as exc:
        print(f"[LyricsService] search_lrclib_query failed: {exc}")
    return []


def get_or_fetch_lyrics(track_id: int, db: Any, force_refresh: bool = False) -> dict[str, Any]:
    """Retrieve lyrics using priority fallback:

    1. Cached word-synchronized lyrics
    2. Cached line-synchronized lyrics
    3. Cached not_found status (prevents repeat external LRCLIB requests)
    4. Local .lrc file next to audio
    5. API word-synchronized lyrics
    6. API line-synchronized lyrics
    7. Plain lyrics
    8. Lyrics unavailable / Instrumental

    With ``force_refresh`` the cache is skipped, and only replaced once the
    provider has actually answered.
    """
    from app.database.models import Track, TrackLyric

    track = db.query(Track).filter(Track.id == track_id).first()
    if not track:
        return {
            "track_id": track_id,
            "provider": "lrclib",
            "provider_record_id": None,
            "title": "",
            "artist": None,
            "album": None,
            "duration": None,
            "plain_lyrics": None,
            "synced_lyrics": None,
            "lines": [],
            "language": None,
            "has_synced": False,
            "has_word_sync": False,
            "fetch_status": "not_found",
            "last_fetched": None,
            "instrumental": False,
            "source": "none",
        }

    # Detach it: the song may be deleted while LRCLIB is answering, and its details
    # must stay readable after the failed save is rolled back
    db.expunge(track)

    # 1. Check database cache first (includes previously cached not_found)
    cached = db.query(TrackLyric).filter(TrackLyric.track_id == track_id).first()
    if cached and not force_refresh:
        parsed_lines = []
        if cached.lyricsfile:
            parsed_lines = parse_lrclib_lyricsfile(cached.lyricsfile)
        if not parsed_lines and cached.synced_lyrics:
            parsed_lines = parse_lrc(cached.synced_lyrics)

        return {
            "track_id": track.id,
            "provider": cached.provider or "lrclib",
            "provider_record_id": cached.provider_record_id,
            "title": track.title,
            "artist": track.artist,
            "album": cached.album or track.album,
            "duration": cached.duration or track.duration,
            "plain_lyrics": cached.plain_lyrics,
            "synced_lyrics": cached.synced_lyrics,
            "lines": parsed_lines,
            "language": cached.language,
            "has_synced": cached.has_synced or bool(cached.synced_lyrics),
            "has_word_sync": cached.has_word_sync or any(bool(l.get("words")) for l in parsed_lines),
            "fetch_status": cached.fetch_status,
            "last_fetched": cached.last_fetched.isoformat() if cached.last_fetched else None,
            "instrumental": cached.instrumental,
            "source": cached.source,
        }

    # Safe upsert helper to prevent SQLite UNIQUE constraint violations
    def _save_or_update_record(data_kwargs: dict[str, Any]) -> Any:
        try:
            existing_rec = db.query(TrackLyric).filter(TrackLyric.track_id == track.id).first()
            if existing_rec:
                for k, v in data_kwargs.items():
                    setattr(existing_rec, k, v)
                db.commit()
                db.refresh(existing_rec)
                return existing_rec
            else:
                new_rec = TrackLyric(track_id=track.id, **data_kwargs)
                db.add(new_rec)
                db.commit()
                db.refresh(new_rec)
                return new_rec
        except Exception as err:
            db.rollback()
            print(f"[LyricsService] Database save error for track {track.id}: {err}")
            return None

    # 2. Check local filesystem for .lrc file next to audio
    local_synced = None
    if track.file_path:
        base, _ = os.path.splitext(track.file_path)
        lrc_path = base + ".lrc"
        if os.path.isfile(lrc_path):
            try:
                with open(lrc_path, "r", encoding="utf-8", errors="ignore") as f:
                    local_synced = f.read()
            except Exception:
                pass

    if local_synced:
        parsed_lines = parse_lrc(local_synced)
        saved_rec = _save_or_update_record({
            "provider": "local",
            "album": track.album,
            "duration": track.duration,
            "plain_lyrics": None,
            "synced_lyrics": local_synced,
            "has_synced": True,
            "has_word_sync": False,
            "fetch_status": "success",
            "instrumental": False,
            "source": "local_file",
        })

        return {
            "track_id": track.id,
            "provider": "local",
            "provider_record_id": None,
            "title": track.title,
            "artist": track.artist,
            "album": track.album,
            "duration": track.duration,
            "plain_lyrics": None,
            "synced_lyrics": local_synced,
            "lines": parsed_lines,
            "language": None,
            "has_synced": True,
            "has_word_sync": False,
            "fetch_status": "success",
            "last_fetched": saved_rec.last_fetched.isoformat() if saved_rec and saved_rec.last_fetched else None,
            "instrumental": False,
            "source": "local_file",
        }

    # 3. Fetch from LRCLIB
    try:
        fetched = fetch_lyrics_from_lrclib(
            title=track.title,
            artist=track.artist,
            album=track.album,
            duration=track.duration,
        )
    except LyricsProviderUnavailable:
        if cached and cached.fetch_status == "success":
            return get_or_fetch_lyrics(track_id, db)
        # Not cached: being offline must not mark the song as having no lyrics
        return {
            "track_id": track.id,
            "title": track.title,
            "artist": track.artist,
            "album": track.album,
            "duration": track.duration,
            "lines": [],
            "fetch_status": "error",
            "source": "none",
        }

    if fetched:
        parsed_lines = []
        if fetched.get("lyricsfile"):
            parsed_lines = parse_lrclib_lyricsfile(fetched.get("lyricsfile"))
        if not parsed_lines and fetched.get("synced_lyrics"):
            parsed_lines = parse_lrc(fetched.get("synced_lyrics"))

        saved_rec = _save_or_update_record({
            "provider": "lrclib",
            "provider_record_id": fetched.get("provider_record_id"),
            "album": fetched.get("album") or track.album,
            "duration": fetched.get("duration") or track.duration,
            "plain_lyrics": fetched.get("plain_lyrics"),
            "synced_lyrics": fetched.get("synced_lyrics"),
            "lyricsfile": fetched.get("lyricsfile"),
            "has_synced": fetched.get("has_synced", False),
            "has_word_sync": fetched.get("has_word_sync", False),
            "fetch_status": "success",
            "instrumental": fetched.get("instrumental", False),
            "source": "lrclib",
        })

        return {
            "track_id": track.id,
            "provider": "lrclib",
            "provider_record_id": fetched.get("provider_record_id"),
            "title": track.title,
            "artist": track.artist,
            "album": fetched.get("album") or track.album,
            "duration": fetched.get("duration") or track.duration,
            "plain_lyrics": fetched.get("plain_lyrics"),
            "synced_lyrics": fetched.get("synced_lyrics"),
            "lines": parsed_lines,
            "language": None,
            "has_synced": fetched.get("has_synced", False),
            "has_word_sync": fetched.get("has_word_sync", False),
            "fetch_status": "success",
            "last_fetched": saved_rec.last_fetched.isoformat() if saved_rec and saved_rec.last_fetched else None,
            "instrumental": fetched.get("instrumental", False),
            "source": "lrclib",
        }

    # Keep lyrics we already have (e.g. a manual pick) if a refresh finds nothing
    if cached and cached.fetch_status == "success":
        return get_or_fetch_lyrics(track_id, db)

    # 4. Not found on LRCLIB: cache not_found so subsequent requests return instantly
    saved_rec = _save_or_update_record({
        "provider": "lrclib",
        "album": track.album,
        "duration": track.duration,
        "fetch_status": "not_found",
        "instrumental": False,
        "source": "none",
    })

    return {
        "track_id": track.id,
        "provider": "lrclib",
        "provider_record_id": None,
        "title": track.title,
        "artist": track.artist,
        "album": track.album,
        "duration": track.duration,
        "plain_lyrics": None,
        "synced_lyrics": None,
        "lines": [],
        "language": None,
        "has_synced": False,
        "has_word_sync": False,
        "fetch_status": "not_found",
        "last_fetched": saved_rec.last_fetched.isoformat() if saved_rec and saved_rec.last_fetched else None,
        "instrumental": False,
        "source": "none",
    }

"""AutoMix AI — Synchronized Lyrics Service.

Finds timed lyrics, down to the word where there are any. Lyrics come from an .lrc file
beside the song, else from LRCLIB (https://lrclib.net), and else from lrcmux
(https://lrcmux.dev), which searches several other providers.
"""

import json
import logging
import re
from datetime import datetime, timezone
from difflib import SequenceMatcher
from pathlib import Path
from typing import Any

import requests

try:
    import yaml
except ImportError:
    yaml = None

logger = logging.getLogger(__name__)

LRCLIB_BASE_URL = "https://lrclib.net/api"
USER_AGENT = "AutoMixAI/1.0"
REQUEST_TIMEOUT = 3.5
# Search results whose length differs more than this are a different recording
MAX_DURATION_DRIFT_SECONDS = 10.0

LRCMUX_URL = "https://api.lrcmux.dev/get"
# It asks several providers in turn
LRCMUX_TIMEOUT = 8.0
# Beyond this the words may still be right, but not when they are sung
MAX_TIMING_DRIFT_SECONDS = 4.0
SAME_TITLE = 0.8

UNKNOWN_NAMES = ("", "unknown", "unknown artist", "unknown album", "single", "none")


class LyricsProviderUnavailable(Exception):
    """A provider could not be reached, so whether lyrics exist is unknown."""


def _plain(text: str | None) -> str:
    """Letters and digits only, to compare names whatever their punctuation."""
    return re.sub(r"[\W_]", "", (text or "").lower())


def _same_title(one: str | None, other: str | None) -> bool:
    return SequenceMatcher(None, _plain(one), _plain(other)).ratio() >= SAME_TITLE


def _pick_best_result(
    results: list[dict[str, Any]], duration: float | None, title: str | None = None
) -> dict[str, Any] | None:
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
        key=lambda r: (
            bool(title and r.get("trackName")) and not _same_title(title, simple_title(r["trackName"])),
            not r.get("hasWordSync"),
            not r.get("syncedLyrics"),
            drift(r),
        ),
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


def simple_title(title: str) -> str:
    """The title as people search for it: without the film it is from, or guests.

    Notes such as "(Female)" stay, as they name a different recording.
    """
    cleaned = clean_track_title(title)
    cleaned = re.sub(r"\s*[(\[]\s*(?:from|feat\.?|ft\.?|with)\b[^)\]]*[)\]]", "", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"\s+(?:-\s+from|feat\.?|ft\.)\s.*$", "", cleaned, flags=re.IGNORECASE)
    return cleaned.strip() or clean_track_title(title)


def artist_names(artist: str | None) -> list[str]:
    """Every artist of a song. Files list them in one text, which no provider finds."""
    if not artist or artist.strip().lower() in UNKNOWN_NAMES:
        return []
    names = re.split(r";|,| / |\s(?:feat\.?|ft\.?)\s", artist, flags=re.IGNORECASE)
    return [name.strip() for name in names if name.strip()]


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
        logger.warning("parse_lrclib_lyricsfile failed: %s", exc)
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


def _lrclib_lyrics(record: dict[str, Any]) -> dict[str, Any]:
    return {
        "provider": "lrclib",
        "provider_record_id": record.get("id"),
        "album": record.get("albumName"),
        "duration": record.get("duration"),
        "plain_lyrics": record.get("plainLyrics"),
        "synced_lyrics": record.get("syncedLyrics"),
        "lyricsfile": record.get("lyricsfile"),
        "has_synced": bool(record.get("syncedLyrics")),
        "has_word_sync": bool(record.get("hasWordSync")),
        "instrumental": bool(record.get("instrumental", False)),
        "source": "lrclib",
    }


def _ask_lrclib(endpoint: str, params: dict[str, Any]) -> Any:
    """Return LRCLIB's answer, or None if it has nothing.

    Raises:
        LyricsProviderUnavailable: If it did not answer.
    """
    try:
        resp = requests.get(
            f"{LRCLIB_BASE_URL}/{endpoint}",
            params=params,
            headers={"User-Agent": USER_AGENT},
            timeout=REQUEST_TIMEOUT,
        )
        if resp.status_code == 200:
            return resp.json()
    except Exception as exc:
        logger.warning("LRCLIB %s failed: %s", endpoint, exc)
        raise LyricsProviderUnavailable(str(exc)) from exc
    if resp.status_code == 404:
        return None
    raise LyricsProviderUnavailable(f"LRCLIB {endpoint} returned HTTP {resp.status_code}")


def fetch_lyrics_from_lrclib(
    title: str,
    artist: str | None = None,
    album: str | None = None,
    duration: float | None = None,
) -> dict[str, Any] | None:
    """Fetch lyrics from LRCLIB: an exact match, else the best result of a search.

    Raises:
        LyricsProviderUnavailable: If nothing was found and a search did not complete.
    """
    clean_title = clean_track_title(title)
    if not clean_title:
        return None

    params: dict[str, Any] = {"track_name": clean_title}
    if artist and artist.strip().lower() not in UNKNOWN_NAMES:
        params["artist_name"] = artist.strip()
    if album and album.strip().lower() not in UNKNOWN_NAMES:
        params["album_name"] = album.strip()
    if duration and duration > 0:
        params["duration"] = int(round(duration))
    try:
        exact = _ask_lrclib("get", params)
        if exact and (exact.get("syncedLyrics") or exact.get("plainLyrics") or exact.get("instrumental")):
            return _lrclib_lyrics(exact)
    except LyricsProviderUnavailable:
        pass  # Slower than searching, so a search may still get through

    short_title, artists = simple_title(title), artist_names(artist)
    found = _ask_lrclib("search", {"q": " ".join([short_title, *artists[:1]])})
    best = _pick_best_result(found, duration, short_title) if isinstance(found, list) else None
    if not best and artists:
        # Listed under another of the artists. The title alone finds other songs too, so
        # it has to be the same one, by someone who is on this recording
        found = _ask_lrclib("search", {"track_name": short_title})
        names = [_plain(name) for name in artists]
        same_song = [
            r
            for r in (found if isinstance(found, list) else [])
            if _same_title(short_title, simple_title(r.get("trackName") or ""))
            and any(name and name in _plain(r.get("artistName")) for name in names)
        ]
        best = _pick_best_result(same_song, duration, short_title)
    return _lrclib_lyrics(best) if best else None


def _lrc_time(seconds: float) -> str:
    return f"{int(seconds // 60):02d}:{seconds % 60:05.2f}"


def fetch_lyrics_from_lrcmux(
    title: str, artist: str | None = None, album: str | None = None, duration: float | None = None
) -> dict[str, Any] | None:
    """Fetch lyrics from lrcmux, which looks through other providers than LRCLIB.

    Raises:
        LyricsProviderUnavailable: If it did not answer.
    """
    short_title, artists = simple_title(title), artist_names(artist)
    if not short_title or not artists:
        return None  # It matches by both, and would guess
    params: dict[str, Any] = {"title": short_title, "artist": artists[0]}
    if duration and duration > 0:
        params["duration"] = int(round(duration))
    try:
        resp = requests.get(LRCMUX_URL, params=params, headers={"User-Agent": USER_AGENT}, timeout=LRCMUX_TIMEOUT)
        if resp.status_code == 404:
            return None
        if resp.status_code != 200:
            raise LyricsProviderUnavailable(f"lrcmux returned HTTP {resp.status_code}")
        answer = resp.json()
        track, meta = answer["track"], answer["meta"]
        lines = [line for line in answer["lines"] or [] if (line.get("text") or "").strip()]
    except LyricsProviderUnavailable:
        raise
    except Exception as exc:
        logger.warning("lrcmux failed: %s", exc)
        raise LyricsProviderUnavailable(str(exc)) from exc

    if not _same_title(short_title, simple_title(track.get("title") or "")):
        return None
    instrumental = bool(meta.get("instrumental"))
    if not lines and not instrumental:
        return None

    length = track.get("duration")
    same_recording = not duration or not length or abs(length - duration) <= MAX_TIMING_DRIFT_SECONDS
    synced = bool(lines) and same_recording and meta.get("level") in ("word", "line")
    timed = [
        {
            "text": line["text"].strip(),
            "start_ms": line.get("start") or 0,
            "words": [{"text": w["text"], "start_ms": w["start"]} for w in line.get("words") or []],
        }
        for line in lines
    ]
    return {
        "provider": "lrcmux",
        "provider_record_id": None,
        "album": track.get("album"),
        "duration": length,
        "plain_lyrics": "\n".join(line["text"] for line in timed) or None,
        "synced_lyrics": "\n".join(f"[{_lrc_time(line['start_ms'] / 1000)}] {line['text']}" for line in timed)
        if synced
        else None,
        # The same format as LRCLIB's: JSON is valid YAML
        "lyricsfile": json.dumps({"lines": timed}, ensure_ascii=False) if synced else None,
        "has_synced": synced,
        "has_word_sync": synced and any(line["words"] for line in timed),
        "instrumental": instrumental,
        "source": "lrcmux",
    }


def fetch_lyrics(
    title: str, artist: str | None = None, album: str | None = None, duration: float | None = None
) -> dict[str, Any] | None:
    """Fetch the best lyrics any provider has, asking the next one only if needed.

    Raises:
        LyricsProviderUnavailable: If nothing was found, but not every provider answered.
    """
    untimed, failure = None, None
    for fetch in (fetch_lyrics_from_lrclib, fetch_lyrics_from_lrcmux):
        try:
            found = fetch(title=title, artist=artist, album=album, duration=duration)
        except LyricsProviderUnavailable as exc:
            failure = exc
            continue
        if found and (found["has_synced"] or found["instrumental"]):
            return found
        untimed = untimed or found
    if untimed:
        return untimed
    if failure:
        raise failure
    return None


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
        logger.warning("search_lrclib_query failed: %s", exc)
    return []


def _timed_lines(lyricsfile: str | None, synced_lyrics: str | None) -> list[dict[str, Any]]:
    return parse_lrclib_lyricsfile(lyricsfile) or parse_lrc(synced_lyrics)


def _response(track: Any, lyrics: dict[str, Any]) -> dict[str, Any]:
    """Describe a song's lyrics, whether they were stored or have just been found."""
    lines = _timed_lines(lyrics.get("lyricsfile"), lyrics.get("synced_lyrics"))
    fetched_at = lyrics.get("last_fetched")
    return {
        "track_id": track.id,
        "provider": lyrics.get("provider") or "none",
        "provider_record_id": lyrics.get("provider_record_id"),
        "title": track.title,
        "artist": track.artist,
        "album": lyrics.get("album") or track.album,
        "duration": lyrics.get("duration") or track.duration,
        "plain_lyrics": lyrics.get("plain_lyrics"),
        "synced_lyrics": lyrics.get("synced_lyrics"),
        "lines": lines,
        "language": lyrics.get("language"),
        "has_synced": bool(lyrics.get("has_synced") or lyrics.get("synced_lyrics")),
        "has_word_sync": bool(lyrics.get("has_word_sync")) or any(line["words"] for line in lines),
        "fetch_status": lyrics.get("fetch_status", "success"),
        "last_fetched": fetched_at.isoformat() if fetched_at else None,
        "instrumental": bool(lyrics.get("instrumental")),
        "source": lyrics.get("source", "none"),
    }


def _save_lyrics(db: Any, track_id: int, lyrics: dict[str, Any]) -> None:
    """Store lyrics, unless the song was deleted while they were being fetched."""
    from app.database.models import TrackLyric

    try:
        record = db.query(TrackLyric).filter(TrackLyric.track_id == track_id).first()
        if not record:
            record = TrackLyric(track_id=track_id)
            db.add(record)
        for column in LYRICS_COLUMNS:
            setattr(record, column, lyrics.get(column, LYRICS_COLUMNS[column]))
        record.last_fetched = datetime.now(timezone.utc)
        db.commit()
    except Exception as exc:
        db.rollback()
        logger.warning("Could not save the lyrics of track %d: %s", track_id, exc)


# What is stored, and its value when there is nothing to say
LYRICS_COLUMNS: dict[str, Any] = {
    "provider": "none",
    "provider_record_id": None,
    "album": None,
    "duration": None,
    "plain_lyrics": None,
    "synced_lyrics": None,
    "lyricsfile": None,
    "has_synced": False,
    "has_word_sync": False,
    "instrumental": False,
    "fetch_status": "success",
    "source": "none",
}


def _lyrics_beside(audio_path: Path) -> dict[str, Any] | None:
    """Lyrics from an .lrc file of the same name in the song's folder."""
    try:
        text = audio_path.with_suffix(".lrc").read_text(encoding="utf-8-sig", errors="ignore")
    except OSError:
        return None
    if not text.strip():
        return None
    synced = bool(parse_lrc(text))
    return {
        "provider": "local",
        "synced_lyrics": text if synced else None,
        "plain_lyrics": None if synced else text.strip(),
        "has_synced": synced,
        "source": "local_file",
    }


def get_or_fetch_lyrics(track_id: int, db: Any, force_refresh: bool = False) -> dict[str, Any]:
    """Return a song's lyrics: the stored ones, else an .lrc file beside it, else a provider's.

    That a song has no lyrics is stored too, so it is not looked up over and over. With
    ``force_refresh`` they are looked up again, and only replaced by a real answer.
    """
    from app.database.models import Track, TrackLyric

    track = db.query(Track).filter(Track.id == track_id).first()
    if not track:
        return {"track_id": track_id, "provider": "none", "title": "", "fetch_status": "not_found", "source": "none"}

    # Detach it: the song may be deleted while a provider is answering, and its details
    # must stay readable after the failed save is rolled back
    db.expunge(track)

    record = db.query(TrackLyric).filter(TrackLyric.track_id == track_id).first()
    stored = {c: getattr(record, c) for c in (*LYRICS_COLUMNS, "language", "last_fetched")} if record else None
    # Older versions only asked LRCLIB, so what they did not find is worth another try
    settled = stored and not (stored["fetch_status"] == "not_found" and stored["provider"] == "lrclib")
    if settled and not force_refresh:
        return _response(track, stored)

    lyrics = _lyrics_beside(track.audio_path)
    if not lyrics:
        try:
            lyrics = fetch_lyrics(track.title, track.artist, track.album, track.duration)
        except LyricsProviderUnavailable:
            if stored and stored["fetch_status"] == "success":
                return _response(track, stored)
            # Not stored: being offline must not mark the song as having no lyrics
            return _response(track, {"fetch_status": "error"})
    if not lyrics:
        # Keep lyrics we already have (e.g. a manual pick) if a refresh finds nothing
        if stored and stored["fetch_status"] == "success":
            return _response(track, stored)
        lyrics = {"fetch_status": "not_found"}

    _save_lyrics(db, track.id, lyrics)
    return _response(track, {**lyrics, "last_fetched": datetime.now(timezone.utc)})

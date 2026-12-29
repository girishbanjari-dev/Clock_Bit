"""Works out when a song is being sung, from its synced lyrics.

Only lyrics already saved for the track are used: planning a mix never goes online.
"""

from sqlalchemy.orm import Session

from app.database.models import Track, TrackLyric
from app.services.lyrics_service import parse_lrc, parse_lrclib_lyricsfile

# Lyrics whose recording differs more than this belong to another version
MAX_LENGTH_DIFFERENCE = 2.0
# Lyrics give the start of each line but not its end, which depends on its length
SECONDS_PER_WORD = 0.45
SHORTEST_LINE = 1.5
LONGEST_LINE = 6.0
LAST_WORD_SECONDS = 1.0

Span = tuple[float, float]


def spans_from_lines(lines: list[dict]) -> list[Span]:
    """Turn timed lyric lines into the spans that are sung."""
    spans: list[Span] = []
    for i, line in enumerate(lines):
        if not line["text"].strip():
            continue  # An empty line marks where the singing pauses
        start = line["time"]
        words = line.get("words") or []
        if words:
            end = max(word["time"] for word in words) + LAST_WORD_SECONDS
        else:
            estimate = len(line["text"].split()) * SECONDS_PER_WORD
            end = start + min(LONGEST_LINE, max(SHORTEST_LINE, estimate))
        if i + 1 < len(lines):
            end = min(end, max(start, lines[i + 1]["time"]))
        spans.append((start, end))
    return spans


def get_sung_spans(track: Track, db: Session) -> list[Span] | None:
    """Return when a track is sung, or None if that isn't known."""
    lyrics = db.query(TrackLyric).filter(TrackLyric.track_id == track.id).first()
    if not lyrics or lyrics.fetch_status != "success":
        return None
    if lyrics.instrumental:
        return []
    if lyrics.duration and track.duration and abs(lyrics.duration - track.duration) > MAX_LENGTH_DIFFERENCE:
        return None
    lines = parse_lrclib_lyricsfile(lyrics.lyricsfile) or parse_lrc(lyrics.synced_lyrics)
    return spans_from_lines(lines) or None

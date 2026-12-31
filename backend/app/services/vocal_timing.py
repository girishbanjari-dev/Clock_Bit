"""Works out when a song is being sung, from its synced lyrics or from its sound.

Only lyrics already saved for the track are used: planning a mix never goes online.
"""

from functools import lru_cache

from app.database.models import Track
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


@lru_cache(maxsize=2000)
def _parse_spans(lyricsfile: str | None, synced_lyrics: str | None) -> tuple[Span, ...]:
    """Parsing is slow, and ranking a library asks for the same lyrics over and over."""
    return tuple(spans_from_lines(parse_lrclib_lyricsfile(lyricsfile) or parse_lrc(synced_lyrics)))


def get_lyric_spans(track: Track) -> list[Span] | None:
    """Return when a track is sung according to its lyrics, or None if they don't say."""
    lyrics = track.lyrics
    if not lyrics or lyrics.fetch_status != "success":
        return None
    if lyrics.instrumental:
        return []
    if lyrics.duration and track.duration and abs(lyrics.duration - track.duration) > MAX_LENGTH_DIFFERENCE:
        return None
    return list(_parse_spans(lyrics.lyricsfile, lyrics.synced_lyrics)) or None


def get_sung_spans(track: Track, profile: dict | None = None) -> list[Span] | None:
    """Return when a track is sung, or None if nothing is known.

    Lyrics are more exact, so the vocal detector only fills in for songs without them.
    """
    spans = get_lyric_spans(track)
    if spans is None and profile:
        spans = [(v["start"], v["end"]) for v in profile["vocal_activity"]["vocal_segments"]]
    return spans

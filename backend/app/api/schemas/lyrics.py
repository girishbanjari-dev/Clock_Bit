"""AutoMix AI — Lyrics Pydantic Schemas."""

from pydantic import BaseModel


class LyricWordSchema(BaseModel):
    """A single timestamped word for karaoke-style word-level synchronization."""
    time: float
    text: str


class LyricLineSchema(BaseModel):
    """A single timestamped lyric line."""
    time: float
    text: str
    words: list[LyricWordSchema] = []


class TrackLyricsResponse(BaseModel):
    """Comprehensive lyrics response containing synchronized lines and metadata."""
    track_id: int
    provider: str = "lrclib"
    provider_record_id: int | None = None
    title: str
    artist: str | None = None
    album: str | None = None
    duration: float | None = None
    plain_lyrics: str | None = None
    synced_lyrics: str | None = None
    lines: list[LyricLineSchema] = []
    language: str | None = None
    has_synced: bool = False
    has_word_sync: bool = False
    fetch_status: str = "success"
    last_fetched: str | None = None
    instrumental: bool = False
    source: str = "none"


class SaveLyricsRequest(BaseModel):
    """Payload to save or override lyrics for a track."""
    track_id: int
    plain_lyrics: str | None = None
    synced_lyrics: str | None = None
    instrumental: bool = False

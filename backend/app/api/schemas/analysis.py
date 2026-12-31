"""Pydantic schemas for Track Analysis models."""

from datetime import datetime

from pydantic import BaseModel


class AnalysisResponse(BaseModel):
    """Full analysis result for a track."""

    id: int
    track_id: int
    bpm: float | None
    musical_key: str | None
    key_confidence: float | None
    energy: float | None
    beat_positions: str | None
    phrase_boundaries: str | None
    vocal_activity: str | None
    analysis_status: str
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class AnalysisQueuedResponse(BaseModel):
    """Response when analysis is queued."""

    message: str
    track_id: int
    status: str


class BeatGrid(BaseModel):
    """Evenly spaced beats, four to the bar, valid between two times."""

    start: float
    end: float
    bpm: float
    downbeat: float


class SongSection(BaseModel):
    """A named part of a song."""

    start: float
    end: float
    label: str
    energy: float


class DeckViewResponse(BaseModel):
    """Everything a deck draws: the waveform, the beats, and the parts of the song."""

    track_id: int
    points_per_second: int
    low: str
    mid: str
    high: str
    grids: list[BeatGrid]
    sections: list[SongSection]
    vocals: list[tuple[float, float]]


class WaveformResponse(BaseModel):
    """Waveform peak data for frontend visualization."""

    track_id: int
    duration: float
    num_peaks: int
    peaks: list[float]

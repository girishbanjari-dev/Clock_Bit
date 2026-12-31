"""Pydantic schemas for Track models."""

from datetime import datetime

from pydantic import BaseModel, Field


# --- Request Schemas ---


class TrackBase(BaseModel):
    """Base schema for track data."""

    title: str = Field(..., min_length=1, max_length=500, description="Track title")
    artist: str | None = Field(None, max_length=500, description="Track artist")
    album: str | None = Field(None, max_length=500, description="Track album")


# --- Response Schemas ---


class TrackResponse(BaseModel):
    """Full track response returned by the API."""

    id: int
    title: str
    artist: str | None
    album: str | None
    file_path: str
    duration: float | None
    format: str
    file_size: int
    file_hash: str
    cover_color: str | None = None
    # Played from the user's own file, and whether that can't be found right now
    linked: bool = False
    missing: bool = False
    created_at: datetime
    updated_at: datetime
    bpm: float | None = None
    musical_key: str | None = None
    energy: float | None = None
    analysis_status: str | None = None

    model_config = {"from_attributes": True}


class TrackListResponse(BaseModel):
    """Paginated list of tracks."""

    tracks: list[TrackResponse]
    total: int


class AnalyzeFirstRequest(BaseModel):
    """Tracks whose analysis is needed soon, the most urgent one first."""

    track_ids: list[int] = Field(max_length=50)


class TrackImportResponse(BaseModel):
    """Response after importing a track."""

    message: str
    track: TrackResponse


class TrackLevelsResponse(BaseModel):
    """How loud a track is, and the gain that evens it out with the others."""

    track_id: int
    loudness_lufs: float | None
    peak_db: float | None
    trim_db: float


class TrackDeleteResponse(BaseModel):
    """Response after deleting a track."""

    message: str
    track_id: int

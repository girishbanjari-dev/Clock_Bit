"""Pydantic schemas for Playlist models."""

from datetime import datetime

from pydantic import BaseModel, Field

from app.api.schemas.tracks import TrackResponse


# --- Request Schemas ---


class PlaylistCreate(BaseModel):
    """Schema for creating a new playlist."""

    name: str = Field(..., min_length=1, max_length=500, description="Playlist name")
    description: str | None = Field(None, description="Playlist description")


class PlaylistAddTrack(BaseModel):
    """Schema for adding a track to a playlist."""

    track_id: int = Field(..., description="ID of the track to add")
    position: int | None = Field(None, ge=0, description="Position in the playlist (auto-assigned if omitted)")


# --- Response Schemas ---


class PlaylistTrackResponse(BaseModel):
    """A track entry within a playlist."""

    id: int
    track_id: int
    position: int
    added_at: datetime
    track: TrackResponse

    model_config = {"from_attributes": True}


class PlaylistResponse(BaseModel):
    """Playlist response without tracks."""

    id: int
    name: str
    description: str | None
    created_at: datetime
    updated_at: datetime
    track_count: int = 0

    model_config = {"from_attributes": True}


class PlaylistDetailResponse(BaseModel):
    """Playlist response with tracks included."""

    id: int
    name: str
    description: str | None
    created_at: datetime
    updated_at: datetime
    tracks: list[PlaylistTrackResponse] = []

    model_config = {"from_attributes": True}


class PlaylistListResponse(BaseModel):
    """List of playlists."""

    playlists: list[PlaylistResponse]
    total: int


class PlaylistDeleteResponse(BaseModel):
    """Response after deleting a playlist."""

    message: str
    playlist_id: int

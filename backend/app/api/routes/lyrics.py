"""AutoMix AI — Lyrics API Routes."""

from typing import Any
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.api.schemas.lyrics import (
    TrackLyricsResponse,
    SaveLyricsRequest,
)
from app.database.connection import get_db
from app.database.models import Track, TrackLyric
from app.services.lyrics_service import (
    get_or_fetch_lyrics,
    search_lrclib_query,
    parse_lrc,
)

router = APIRouter(prefix="/api/lyrics", tags=["lyrics"])


@router.get("/track/{track_id}", response_model=TrackLyricsResponse)
def get_track_lyrics(
    track_id: int,
    force_refresh: bool = Query(False, description="Bypass cache and refetch from LRCLIB"),
    db: Session = Depends(get_db),
) -> Any:
    """Retrieve synchronized lyrics for a track, auto-fetching from LRCLIB if needed."""
    track = db.query(Track).filter(Track.id == track_id).first()
    if not track:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Track with ID {track_id} not found",
        )

    lyrics_data = get_or_fetch_lyrics(track_id, db, force_refresh=force_refresh)
    return TrackLyricsResponse(**lyrics_data)


@router.get("/search")
def search_lyrics(
    q: str = Query(..., min_length=1, description="Search query (track name and/or artist)"),
) -> Any:
    """Search LRCLIB open-source database for lyrics."""
    return search_lrclib_query(q)


@router.post("/save", response_model=TrackLyricsResponse)
def save_custom_lyrics(
    payload: SaveLyricsRequest,
    db: Session = Depends(get_db),
) -> Any:
    """Save or override lyrics for a specific track."""
    track = db.query(Track).filter(Track.id == payload.track_id).first()
    if not track:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Track with ID {payload.track_id} not found",
        )

    existing = db.query(TrackLyric).filter(TrackLyric.track_id == payload.track_id).first()
    if existing:
        existing.plain_lyrics = payload.plain_lyrics
        existing.synced_lyrics = payload.synced_lyrics
        existing.instrumental = payload.instrumental
        # Clear anything describing the previous lyrics, or it would win over the override
        existing.lyricsfile = None
        existing.provider_record_id = None
        existing.has_synced = bool(payload.synced_lyrics)
        existing.has_word_sync = False
        existing.fetch_status = "success"
        existing.source = "user_override"
        db.commit()
        db.refresh(existing)
        target = existing
    else:
        target = TrackLyric(
            track_id=payload.track_id,
            plain_lyrics=payload.plain_lyrics,
            synced_lyrics=payload.synced_lyrics,
            instrumental=payload.instrumental,
            has_synced=bool(payload.synced_lyrics),
            source="user_override",
        )
        db.add(target)
        db.commit()
        db.refresh(target)

    return TrackLyricsResponse(
        track_id=track.id,
        title=track.title,
        artist=track.artist,
        instrumental=target.instrumental,
        plain_lyrics=target.plain_lyrics,
        synced_lyrics=target.synced_lyrics,
        lines=parse_lrc(target.synced_lyrics),
        has_synced=target.has_synced,
        source=target.source,
    )

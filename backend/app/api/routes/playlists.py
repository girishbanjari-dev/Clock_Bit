"""Playlist CRUD endpoints."""

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func
from sqlalchemy.orm import Session, joinedload

from app.database.connection import get_db
from app.database.models import Playlist, PlaylistTrack, Track
from app.api.routes.tracks import build_track_response
from app.api.schemas.playlists import (
    PlaylistAddTrack,
    PlaylistCreate,
    PlaylistDeleteResponse,
    PlaylistDetailResponse,
    PlaylistListResponse,
    PlaylistResponse,
    PlaylistTrackResponse,
)

router = APIRouter(prefix="/api/playlists", tags=["playlists"])


def _build_entry_response(entry: PlaylistTrack) -> PlaylistTrackResponse:
    """Build a playlist entry whose track includes its analysis metrics."""
    return PlaylistTrackResponse(
        id=entry.id,
        track_id=entry.track_id,
        position=entry.position,
        added_at=entry.added_at,
        track=build_track_response(entry.track),
    )


@router.post("", response_model=PlaylistResponse, status_code=201)
async def create_playlist(
    data: PlaylistCreate,
    db: Session = Depends(get_db),
) -> PlaylistResponse:
    """Create a new playlist.

    Args:
        data: Playlist creation data.
        db: Database session.

    Returns:
        The newly created playlist.
    """
    playlist = Playlist(name=data.name, description=data.description)
    db.add(playlist)
    db.commit()
    db.refresh(playlist)
    return PlaylistResponse.model_validate(playlist)


@router.get("", response_model=PlaylistListResponse)
async def list_playlists(
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
) -> PlaylistListResponse:
    """List all playlists.

    Args:
        skip: Pagination offset.
        limit: Pagination page size.
        db: Database session.

    Returns:
        Paginated list of playlists.
    """
    total = db.query(Playlist).count()
    playlists = (
        db.query(Playlist)
        .order_by(Playlist.created_at.desc())
        .offset(skip)
        .limit(limit)
        .all()
    )
    counts = dict(
        db.query(PlaylistTrack.playlist_id, func.count(PlaylistTrack.id))
        .filter(PlaylistTrack.playlist_id.in_([p.id for p in playlists]))
        .group_by(PlaylistTrack.playlist_id)
        .all()
    )
    return PlaylistListResponse(
        playlists=[
            PlaylistResponse.model_validate(p).model_copy(update={"track_count": counts.get(p.id, 0)})
            for p in playlists
        ],
        total=total,
    )


@router.get("/{playlist_id}", response_model=PlaylistDetailResponse)
async def get_playlist(
    playlist_id: int,
    db: Session = Depends(get_db),
) -> PlaylistDetailResponse:
    """Get a playlist with all its tracks.

    Args:
        playlist_id: ID of the playlist.
        db: Database session.

    Returns:
        Playlist details with ordered track list.
    """
    playlist = (
        db.query(Playlist)
        .options(
            joinedload(Playlist.tracks).joinedload(PlaylistTrack.track).joinedload(Track.analysis)
        )
        .filter(Playlist.id == playlist_id)
        .first()
    )
    if not playlist:
        raise HTTPException(status_code=404, detail=f"Playlist with ID {playlist_id} not found.")
    return PlaylistDetailResponse(
        id=playlist.id,
        name=playlist.name,
        description=playlist.description,
        created_at=playlist.created_at,
        updated_at=playlist.updated_at,
        tracks=[_build_entry_response(entry) for entry in playlist.tracks],
    )


@router.post("/{playlist_id}/tracks", response_model=PlaylistTrackResponse, status_code=201)
async def add_track_to_playlist(
    playlist_id: int,
    data: PlaylistAddTrack,
    db: Session = Depends(get_db),
) -> PlaylistTrackResponse:
    """Add a track to a playlist.

    Args:
        playlist_id: ID of the playlist.
        data: Track ID and optional position.
        db: Database session.

    Returns:
        The new playlist-track entry.
    """
    # Verify playlist exists
    playlist = db.query(Playlist).filter(Playlist.id == playlist_id).first()
    if not playlist:
        raise HTTPException(status_code=404, detail=f"Playlist with ID {playlist_id} not found.")

    # Verify track exists
    track = db.query(Track).filter(Track.id == data.track_id).first()
    if not track:
        raise HTTPException(status_code=404, detail=f"Track with ID {data.track_id} not found.")

    already_added = (
        db.query(PlaylistTrack)
        .filter(PlaylistTrack.playlist_id == playlist_id, PlaylistTrack.track_id == data.track_id)
        .first()
    )
    if already_added:
        raise HTTPException(
            status_code=409, detail=f"'{track.title}' is already in '{playlist.name}'."
        )

    # Determine position
    if data.position is not None:
        position = data.position
    else:
        # Auto-assign to end
        max_pos = (
            db.query(func.max(PlaylistTrack.position))
            .filter(PlaylistTrack.playlist_id == playlist_id)
            .scalar()
        )
        position = (max_pos or 0) + 1

    entry = PlaylistTrack(
        playlist_id=playlist_id,
        track_id=data.track_id,
        position=position,
    )
    db.add(entry)
    db.commit()
    db.refresh(entry)

    return _build_entry_response(entry)


@router.delete("/{playlist_id}/tracks/{track_id}")
async def remove_track_from_playlist(
    playlist_id: int,
    track_id: int,
    db: Session = Depends(get_db),
) -> dict:
    """Remove a track from a playlist.

    Args:
        playlist_id: ID of the playlist.
        track_id: ID of the track to remove.
        db: Database session.

    Returns:
        Confirmation dict.
    """
    entry = (
        db.query(PlaylistTrack)
        .filter(
            PlaylistTrack.playlist_id == playlist_id,
            PlaylistTrack.track_id == track_id,
        )
        .first()
    )
    if not entry:
        raise HTTPException(status_code=404, detail="Track is not in this playlist.")

    db.delete(entry)
    db.commit()

    return {
        "message": "Track removed from playlist.",
        "playlist_id": playlist_id,
        "track_id": track_id,
    }


@router.delete("/{playlist_id}", response_model=PlaylistDeleteResponse)
async def delete_playlist(
    playlist_id: int,
    db: Session = Depends(get_db),
) -> PlaylistDeleteResponse:
    """Delete a playlist.

    Args:
        playlist_id: ID of the playlist to delete.
        db: Database session.

    Returns:
        Deletion confirmation.
    """
    playlist = db.query(Playlist).filter(Playlist.id == playlist_id).first()
    if not playlist:
        raise HTTPException(status_code=404, detail=f"Playlist with ID {playlist_id} not found.")

    db.delete(playlist)
    db.commit()

    return PlaylistDeleteResponse(
        message=f"Playlist '{playlist.name}' deleted successfully.",
        playlist_id=playlist_id,
    )

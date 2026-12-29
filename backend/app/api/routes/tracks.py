"""Track CRUD endpoints."""

import logging
from pathlib import Path

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, UploadFile, File
from fastapi.responses import FileResponse
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload

from app.config import settings
from app.database.connection import get_db
from app.database.models import AnalysisStatus, Track, TrackAnalysis
from app.api.schemas.tracks import (
    TrackDeleteResponse,
    TrackImportResponse,
    TrackListResponse,
    TrackResponse,
)
from app.services.track_service import (
    compute_file_hash,
    delete_track_caches,
    delete_track_file,
    extract_audio_metadata,
    extract_title_from_filename,
    save_uploaded_file,
    validate_file_extension,
    validate_file_size,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/tracks", tags=["tracks"])


def build_track_response(track: Track) -> TrackResponse:
    """Build a TrackResponse and populate analysis metrics if available."""
    res = TrackResponse.model_validate(track)
    if track.analysis:
        res.bpm = track.analysis.bpm
        res.musical_key = track.analysis.musical_key
        res.energy = track.analysis.energy
        status_val = track.analysis.analysis_status
        res.analysis_status = status_val.value if hasattr(status_val, "value") else str(status_val)
    return res


@router.post("/import", response_model=TrackImportResponse, status_code=201)
async def import_track(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(..., description="Audio file to import"),
    db: Session = Depends(get_db),
) -> TrackImportResponse:
    """Import a local audio file into the library.

    Validates file format and size, computes a SHA-256 hash to detect
    duplicates, saves the file to storage, and creates a database record.

    Args:
        file: The uploaded audio file.
        db: Database session.

    Returns:
        Import confirmation with the new track record.
    """
    if not file.filename:
        raise HTTPException(status_code=400, detail="Filename is required.")

    # Validate extension
    try:
        extension = validate_file_extension(file.filename)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    # Read all content to determine size
    content = await file.read()
    file_size = len(content)
    await file.seek(0)

    # Validate size
    try:
        validate_file_size(file_size)
    except ValueError as exc:
        raise HTTPException(status_code=413, detail=str(exc))

    # Compute hash for duplicate detection
    file_hash = await compute_file_hash(file)

    # Check for duplicate
    existing = db.query(Track).filter(Track.file_hash == file_hash).first()
    if existing:
        raise HTTPException(
            status_code=409,
            detail=f"This file has already been imported as '{existing.title}' (ID: {existing.id}).",
        )

    # Save file
    saved_path = await save_uploaded_file(file, file_hash, extension)

    # Extract metadata (ID3 tags and accurate duration)
    meta = extract_audio_metadata(saved_path, file.filename)

    # Create database record
    track = Track(
        title=meta["title"],
        artist=meta["artist"],
        album=meta["album"],
        file_path=str(saved_path),
        duration=meta["duration"],
        format=extension,
        file_size=file_size,
        file_hash=file_hash,
        # Recorded up front so clients know a result is on its way
        analysis=TrackAnalysis(analysis_status=AnalysisStatus.PENDING),
    )
    db.add(track)
    db.commit()
    db.refresh(track)

    # Automatically queue Phase 3 audio analysis in background
    from app.api.routes.analysis import run_analysis_task
    background_tasks.add_task(run_analysis_task, track.id)

    return TrackImportResponse(
        message=f"Track '{meta['title']}' imported successfully.",
        track=build_track_response(track),
    )


@router.get("", response_model=TrackListResponse)
async def list_tracks(
    search: str | None = Query(None, description="Search tracks by title or artist"),
    format: str | None = Query(None, description="Filter by audio format"),
    skip: int = Query(0, ge=0, description="Number of records to skip"),
    limit: int = Query(50, ge=1, le=200, description="Maximum number of records to return"),
    db: Session = Depends(get_db),
) -> TrackListResponse:
    """List all tracks with optional search and filtering.

    Args:
        search: Optional search term to filter by title or artist.
        format: Optional format filter (mp3, wav, flac).
        skip: Pagination offset.
        limit: Pagination page size.
        db: Database session.

    Returns:
        Paginated list of tracks and total count.
    """
    query = db.query(Track).options(joinedload(Track.analysis))

    if search:
        pattern = f"%{search}%"
        query = query.filter(
            or_(
                Track.title.ilike(pattern),
                Track.artist.ilike(pattern),
            )
        )

    if format:
        query = query.filter(Track.format == format.lower())

    total = query.count()
    tracks = query.order_by(Track.created_at.desc(), Track.id.desc()).offset(skip).limit(limit).all()

    return TrackListResponse(
        tracks=[build_track_response(t) for t in tracks],
        total=total,
    )


@router.get("/{track_id}", response_model=TrackResponse)
async def get_track(
    track_id: int,
    db: Session = Depends(get_db),
) -> TrackResponse:
    """Get details for a single track.

    Args:
        track_id: ID of the track.
        db: Database session.

    Returns:
        Track details.
    """
    track = (
        db.query(Track)
        .options(joinedload(Track.analysis))
        .filter(Track.id == track_id)
        .first()
    )
    if not track:
        raise HTTPException(status_code=404, detail=f"Track with ID {track_id} not found.")
    return build_track_response(track)


@router.get("/{track_id}/stream")
async def stream_track(
    track_id: int,
    db: Session = Depends(get_db),
) -> FileResponse:
    """Stream audio file for playback with HTTP Range request support.

    Args:
        track_id: ID of the track to stream.
        db: Database session.

    Returns:
        FileResponse streaming the audio file.
    """
    track = db.query(Track).filter(Track.id == track_id).first()
    if not track:
        raise HTTPException(status_code=404, detail=f"Track with ID {track_id} not found.")

    audio_path = Path(track.file_path).resolve()
    base_dir = settings.music_storage_resolved.resolve()
    # Normalize paths for cross-platform containment verification
    try:
        audio_path.relative_to(base_dir)
    except ValueError:
        if not str(audio_path).lower().startswith(str(base_dir).lower()):
            raise HTTPException(status_code=403, detail="Access denied: audio path outside storage directory.")

    if not audio_path.exists():
        raise HTTPException(status_code=404, detail="Audio file not found on storage disk.")

    media_type = f"audio/{track.format}" if track.format != "mp3" else "audio/mpeg"
    return FileResponse(
        path=str(audio_path),
        media_type=media_type,
        filename=f"{track.title}.{track.format}",
    )


@router.delete("/{track_id}", response_model=TrackDeleteResponse)
async def delete_track(
    track_id: int,
    db: Session = Depends(get_db),
) -> TrackDeleteResponse:
    """Delete a track and its associated file.

    Args:
        track_id: ID of the track to delete.
        db: Database session.

    Returns:
        Deletion confirmation.
    """
    track = db.query(Track).filter(Track.id == track_id).first()
    if not track:
        raise HTTPException(status_code=404, detail=f"Track with ID {track_id} not found.")

    title, file_path = track.title, track.file_path

    # Delete the database record (cascades to analysis, playlist entries, transitions)
    db.delete(track)
    db.commit()

    # Then the files. Windows refuses to delete a file that is still being streamed;
    # that leaves an orphaned file, not a broken library entry.
    try:
        delete_track_file(file_path)
        delete_track_caches(track_id)
    except OSError as exc:
        logger.warning("Could not remove files for deleted track %d: %s", track_id, exc)

    return TrackDeleteResponse(
        message=f"Track '{title}' deleted successfully.",
        track_id=track_id,
    )

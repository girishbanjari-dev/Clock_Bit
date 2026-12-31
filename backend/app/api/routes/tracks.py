"""Track CRUD endpoints."""

import errno
import logging

from fastapi import APIRouter, Depends, HTTPException, Query, UploadFile, File
from fastapi.responses import FileResponse, Response
from sqlalchemy import or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.audio_analysis.loudness import measure_loudness, trim_for
from app.audio_analysis.mix_profile import load_mix_profile
from app.config import settings
from app.database.connection import get_db
from app.database.models import AnalysisStatus, Track, TrackAnalysis
from app.api.schemas.tracks import (
    TrackDeleteResponse,
    TrackImportResponse,
    TrackLevelsResponse,
    TrackListResponse,
    TrackResponse,
)
from app.services import analysis_queue
from app.services.cover_service import CoverSize, delete_covers, get_cover, store_cover
from app.services.loop_clip import LONGEST_CLIP_SECONDS, cut_loop
from app.services.track_service import (
    compute_file_hash,
    delete_track_caches,
    delete_track_file,
    extract_audio_metadata,
    extract_title_from_filename,
    is_inside_music_storage,
    save_uploaded_file,
    validate_file_extension,
    validate_file_size,
)

logger = logging.getLogger(__name__)

# Beats, sections and vocals are long texts that no list shows
ANALYSIS_SUMMARY = joinedload(Track.analysis).load_only(
    TrackAnalysis.bpm, TrackAnalysis.musical_key, TrackAnalysis.energy, TrackAnalysis.analysis_status
)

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


def _duplicate_error(existing: Track) -> HTTPException:
    return HTTPException(
        status_code=409,
        detail=f"This file has already been imported as '{existing.title}' (ID: {existing.id}).",
    )


@router.post("/import", response_model=TrackImportResponse, status_code=201)
def import_track(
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

    try:
        validate_file_size(file.size or 0)
    except ValueError as exc:
        raise HTTPException(status_code=413, detail=str(exc))

    # Compute hash for duplicate detection
    file_hash = compute_file_hash(file.file)

    # Check for duplicate
    existing = db.query(Track).filter(Track.file_hash == file_hash).first()
    if existing:
        raise _duplicate_error(existing)

    try:
        saved_path = save_uploaded_file(file.file, file_hash, extension)
    except OSError as exc:
        logger.exception("Could not store %s", file.filename)
        reason = "The disk is full." if exc.errno == errno.ENOSPC else "The file could not be saved."
        raise HTTPException(status_code=507, detail=reason)

    # Extract metadata (ID3 tags and accurate duration)
    meta = extract_audio_metadata(saved_path, file.filename)

    # Create database record
    track = Track(
        title=meta["title"],
        artist=meta["artist"],
        album=meta["album"],
        file_path=saved_path.name,
        duration=meta["duration"],
        format=extension,
        file_size=file.size or saved_path.stat().st_size,
        file_hash=file_hash,
        cover_color=store_cover(saved_path),
        # Recorded up front so clients know a result is on its way
        analysis=TrackAnalysis(analysis_status=AnalysisStatus.PENDING),
    )
    db.add(track)
    try:
        db.commit()
    except IntegrityError:
        # The same file was uploaded twice at once, and the other request won
        db.rollback()
        existing = db.query(Track).filter(Track.file_hash == file_hash).first()
        if not existing:
            raise
        raise _duplicate_error(existing)
    db.refresh(track)

    analysis_queue.submit(track.id)

    return TrackImportResponse(
        message=f"Track '{meta['title']}' imported successfully.",
        track=build_track_response(track),
    )


@router.get("", response_model=TrackListResponse)
def list_tracks(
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
    query = db.query(Track).options(ANALYSIS_SUMMARY)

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
def get_track(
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


@router.get("/{track_id}/levels", response_model=TrackLevelsResponse)
def get_track_levels(track_id: int, db: Session = Depends(get_db)) -> TrackLevelsResponse:
    """Get a track's loudness and the playback gain that evens it out.

    Uses the cached mix profile, or measures the file directly when there is none
    yet: that takes about a second and little memory.
    """
    track = db.query(Track).filter(Track.id == track_id).first()
    if not track:
        raise HTTPException(status_code=404, detail=f"Track with ID {track_id} not found.")

    audio_path = track.audio_path
    profile = load_mix_profile(track_id, audio_path)
    if profile:
        loudness = profile["loudness"]
    else:
        try:
            loudness = measure_loudness(audio_path)
        except (OSError, RuntimeError) as exc:
            logger.warning("Could not measure the loudness of track %d: %s", track_id, exc)
            loudness = {"lufs": None, "peak_db": None}
    return TrackLevelsResponse(
        track_id=track_id,
        loudness_lufs=loudness["lufs"],
        peak_db=loudness["peak_db"],
        trim_db=trim_for(loudness, settings.TARGET_LOUDNESS_LUFS),
    )


@router.get("/{track_id}/cover")
def get_track_cover(
    track_id: int,
    size: CoverSize = Query("small", description="small (144 px) or large (720 px)"),
    db: Session = Depends(get_db),
) -> FileResponse:
    """Get the album cover stored inside a track's audio file."""
    track = db.query(Track).filter(Track.id == track_id).first()
    cover = get_cover(track.audio_path, size) if track else None
    if not cover:
        raise HTTPException(status_code=404, detail="This song has no cover.")
    # The app adds the file's hash to the address, so a cover never changes under it
    return FileResponse(cover, media_type="image/jpeg", headers={"Cache-Control": "public, max-age=31536000, immutable"})


@router.get("/{track_id}/clip")
def get_track_clip(
    track_id: int,
    start: float = Query(..., ge=0, description="Where the clip begins, in seconds"),
    length: float = Query(..., gt=0, le=LONGEST_CLIP_SECONDS, description="Its length in seconds"),
    follows: float | None = Query(None, ge=0, description="Where the song is when the clip takes over"),
    db: Session = Depends(get_db),
) -> Response:
    """Get a piece of a track as WAV that can be repeated without a click.

    Transitions use it to hold a song on a few bars.
    """
    track = db.query(Track).filter(Track.id == track_id).first()
    if not track or not track.audio_path.is_file():
        raise HTTPException(status_code=404, detail=f"Track with ID {track_id} not found.")
    try:
        clip = cut_loop(track.audio_path, start, length, follows)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    return Response(clip, media_type="audio/wav", headers={"Cache-Control": "private, max-age=3600"})


@router.get("/{track_id}/stream")
def stream_track(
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

    audio_path = track.audio_path.resolve()
    if not is_inside_music_storage(audio_path):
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
def delete_track(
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

    title, audio_path = track.title, track.audio_path

    # Delete the database record (cascades to analysis, playlist entries, transitions)
    db.delete(track)
    db.commit()

    # Then the files. Windows refuses to delete a file that is still being streamed;
    # that leaves an orphaned file, not a broken library entry.
    try:
        delete_covers(audio_path)
        delete_track_file(audio_path)
        delete_track_caches(track_id)
    except OSError as exc:
        logger.warning("Could not remove files for deleted track %d: %s", track_id, exc)

    return TrackDeleteResponse(
        message=f"Track '{title}' deleted successfully.",
        track_id=track_id,
    )

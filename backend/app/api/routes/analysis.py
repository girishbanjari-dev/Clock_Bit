"""Analysis stub endpoints (actual analysis in Phase 3)."""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database.connection import get_db
from app.database.models import AnalysisStatus, Track, TrackAnalysis
from app.api.schemas.analysis import AnalysisQueuedResponse, AnalysisResponse

router = APIRouter(prefix="/api/tracks", tags=["analysis"])


@router.post("/{track_id}/analyze", response_model=AnalysisQueuedResponse, status_code=202)
async def queue_analysis(
    track_id: int,
    db: Session = Depends(get_db),
) -> AnalysisQueuedResponse:
    """Queue audio analysis for a track.

    In Phase 1 this is a stub that creates a pending analysis record.
    Actual audio analysis will be implemented in Phase 3.

    Args:
        track_id: ID of the track to analyze.
        db: Database session.

    Returns:
        Confirmation that analysis has been queued.
    """
    track = db.query(Track).filter(Track.id == track_id).first()
    if not track:
        raise HTTPException(status_code=404, detail=f"Track with ID {track_id} not found.")

    # Check for existing analysis
    existing = db.query(TrackAnalysis).filter(TrackAnalysis.track_id == track_id).first()
    if existing:
        if existing.analysis_status == AnalysisStatus.COMPLETED:
            raise HTTPException(
                status_code=409,
                detail=f"Track {track_id} has already been analyzed.",
            )
        if existing.analysis_status in (AnalysisStatus.PENDING, AnalysisStatus.PROCESSING):
            return AnalysisQueuedResponse(
                message="Analysis is already in progress.",
                track_id=track_id,
                status=existing.analysis_status,
            )
        # If failed, allow re-queue
        existing.analysis_status = AnalysisStatus.PENDING
        db.commit()
        return AnalysisQueuedResponse(
            message="Analysis re-queued.",
            track_id=track_id,
            status=AnalysisStatus.PENDING,
        )

    # Create new analysis record
    analysis = TrackAnalysis(
        track_id=track_id,
        analysis_status=AnalysisStatus.PENDING,
    )
    db.add(analysis)
    db.commit()

    return AnalysisQueuedResponse(
        message="Analysis queued. Processing will begin shortly.",
        track_id=track_id,
        status=AnalysisStatus.PENDING,
    )


@router.get("/{track_id}/analysis", response_model=AnalysisResponse)
async def get_analysis(
    track_id: int,
    db: Session = Depends(get_db),
) -> AnalysisResponse:
    """Get analysis results for a track.

    Args:
        track_id: ID of the track.
        db: Database session.

    Returns:
        Analysis results if available.
    """
    # Verify track exists
    track = db.query(Track).filter(Track.id == track_id).first()
    if not track:
        raise HTTPException(status_code=404, detail=f"Track with ID {track_id} not found.")

    analysis = db.query(TrackAnalysis).filter(TrackAnalysis.track_id == track_id).first()
    if not analysis:
        raise HTTPException(
            status_code=404,
            detail=f"No analysis found for track {track_id}. Queue analysis first via POST /api/tracks/{track_id}/analyze.",
        )

    return AnalysisResponse.model_validate(analysis)

"""Audio Analysis API endpoints."""

import json
import logging

from fastapi import APIRouter, Depends, HTTPException
import librosa
from sqlalchemy.orm import Session

from app.config import settings
from app.database.connection import get_db
from app.database.models import AnalysisStatus, Track, TrackAnalysis
from app.api.schemas.analysis import (
    AnalysisQueuedResponse,
    AnalysisResponse,
    BeatGrid,
    DeckViewResponse,
    WaveformResponse,
)
from app.audio_analysis.deck_waveform import get_deck_waveform
from app.audio_analysis.gate import heavy_audio_work
from app.audio_analysis.waveform_generator import generate_waveform_peaks
from app.services import analysis_queue
from app.services.mix_profile_service import cached_mix_profile
from app.services.vocal_timing import get_sung_spans

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/tracks", tags=["analysis"])

# Seconds from either end in which a drifting song's local tempo is trusted
GRID_REACH = 50.0


@router.post("/{track_id}/analyze", response_model=AnalysisQueuedResponse, status_code=202)
def queue_analysis(
    track_id: int,
    db: Session = Depends(get_db),
) -> AnalysisQueuedResponse:
    """Queue audio analysis for a track.

    Runs asynchronous Librosa analysis in background, computing BPM, beat grid,
    musical key, and energy profile.

    Args:
        track_id: ID of the track to analyze.
        db: Database session.

    Returns:
        Confirmation that analysis has been queued.
    """
    track = db.query(Track).filter(Track.id == track_id).first()
    if not track:
        raise HTTPException(status_code=404, detail=f"Track with ID {track_id} not found.")

    analysis = db.query(TrackAnalysis).filter(TrackAnalysis.track_id == track_id).first()
    if analysis and analysis.analysis_status == AnalysisStatus.PROCESSING:
        return AnalysisQueuedResponse(
            message="Analysis is already in progress.",
            track_id=track_id,
            status=AnalysisStatus.PROCESSING,
        )

    if not analysis:
        analysis = TrackAnalysis(track_id=track_id, analysis_status=AnalysisStatus.PENDING)
        db.add(analysis)
        db.commit()
    else:
        analysis.analysis_status = AnalysisStatus.PENDING
        db.commit()

    analysis_queue.submit(track_id)

    return AnalysisQueuedResponse(
        message="Analysis queued. Processing will complete in background.",
        track_id=track_id,
        status=AnalysisStatus.PENDING,
    )


@router.get("/{track_id}/analysis", response_model=AnalysisResponse)
def get_analysis(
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


def _beat_grids(profile: dict) -> list[BeatGrid]:
    """The song's beats: one grid if the tempo holds, otherwise one for each end."""
    head, tail, end = profile["head"], profile["tail"], profile["duration"]
    if head["steady"] and tail["steady"] and head["bpm"] == tail["bpm"]:
        return [BeatGrid(start=0.0, end=end, bpm=tail["bpm"], downbeat=tail["downbeat"])]
    grids = []
    if head["steady"]:
        grids.append(BeatGrid(start=0.0, end=min(end, GRID_REACH), bpm=head["bpm"], downbeat=head["downbeat"]))
    if tail["steady"]:
        start = max(0.0, end - GRID_REACH)
        grids.append(BeatGrid(start=start, end=end, bpm=tail["bpm"], downbeat=tail["downbeat"]))
    return grids


@router.get("/{track_id}/deck", response_model=DeckViewResponse)
def get_deck_view(track_id: int, db: Session = Depends(get_db)) -> DeckViewResponse:
    """Get the detailed waveform, beat grid and sections drawn on a DJ deck.

    Beats, sections and vocals are empty until the track's mix profile is ready.
    """
    track = db.query(Track).filter(Track.id == track_id).first()
    if not track:
        raise HTTPException(status_code=404, detail=f"Track with ID {track_id} not found.")
    waveform = get_deck_waveform(track_id, track.audio_path, track.source_key)
    if not waveform:
        raise HTTPException(status_code=404, detail="Audio file not found on disk.")

    profile = cached_mix_profile(track)
    return DeckViewResponse(
        track_id=track_id,
        points_per_second=waveform["points_per_second"],
        low=waveform["low"],
        mid=waveform["mid"],
        high=waveform["high"],
        grids=_beat_grids(profile) if profile else [],
        sections=profile["structure"]["sections"] if profile else [],
        vocals=get_sung_spans(track, profile) or [],
    )


@router.get("/{track_id}/waveform", response_model=WaveformResponse)
def get_waveform(
    track_id: int,
    db: Session = Depends(get_db),
) -> WaveformResponse:
    """Get waveform peak points for audio visualization.

    Loads pre-cached waveform if available, or generates it on the fly.

    Args:
        track_id: ID of the track.
        db: Database session.

    Returns:
        WaveformResponse with normalized peak array.
    """
    track = db.query(Track).filter(Track.id == track_id).first()
    if not track:
        raise HTTPException(status_code=404, detail=f"Track with ID {track_id} not found.")

    waveform_file = settings.waveform_path_resolved / f"{track_id}.json"
    if waveform_file.exists():
        try:
            with open(waveform_file, "r", encoding="utf-8") as f:
                data = json.load(f)
                return WaveformResponse(
                    track_id=track_id,
                    duration=data.get("duration", track.duration or 0.0),
                    num_peaks=len(data.get("peaks", [])),
                    peaks=data.get("peaks", []),
                )
        except Exception:
            pass

    # If waveform file does not exist yet, generate from audio file
    audio_path = track.audio_path
    if not audio_path.exists():
        raise HTTPException(status_code=404, detail="Audio file not found on disk.")

    with heavy_audio_work:
        y, sr = librosa.load(str(audio_path), sr=22050, mono=True)
    peaks = generate_waveform_peaks(y, num_peaks=200)
    duration = float(librosa.get_duration(y=y, sr=sr))

    # Cache for future requests
    settings.waveform_path_resolved.mkdir(parents=True, exist_ok=True)
    with open(waveform_file, "w", encoding="utf-8") as f:
        json.dump(
            {
                "track_id": track_id,
                "duration": round(duration, 2),
                "num_peaks": len(peaks),
                "peaks": peaks,
            },
            f,
        )

    return WaveformResponse(
        track_id=track_id,
        duration=round(duration, 2),
        num_peaks=len(peaks),
        peaks=peaks,
    )

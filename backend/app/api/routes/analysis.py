"""Audio Analysis API endpoints."""

import json
import logging
from pathlib import Path

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
import librosa
from sqlalchemy.orm import Session

from app.config import settings
from app.database.connection import SessionLocal, get_db
from app.database.models import AnalysisStatus, Track, TrackAnalysis
from app.api.schemas.analysis import (
    AnalysisQueuedResponse,
    AnalysisResponse,
    WaveformResponse,
)
from app.audio_analysis.analyzer import analyze_track_audio
from app.audio_analysis.waveform_generator import generate_waveform_peaks

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/tracks", tags=["analysis"])


def run_analysis_task(track_id: int) -> None:
    """Background task to run audio analysis and update database.

    Args:
        track_id: ID of the track to analyze.
    """
    db = SessionLocal()
    try:
        track = db.query(Track).filter(Track.id == track_id).first()
        if not track:
            logger.error("Track %d not found for analysis", track_id)
            return

        analysis = db.query(TrackAnalysis).filter(TrackAnalysis.track_id == track_id).first()
        if not analysis:
            analysis = TrackAnalysis(track_id=track_id, analysis_status=AnalysisStatus.PROCESSING)
            db.add(analysis)
        else:
            analysis.analysis_status = AnalysisStatus.PROCESSING
        db.commit()

        # Run analysis
        audio_path = Path(track.file_path)
        if not audio_path.exists():
            logger.error("Audio file %s not found on disk", track.file_path)
            analysis.analysis_status = AnalysisStatus.FAILED
            db.commit()
            return

        res = analyze_track_audio(audio_path, track_id)

        # Update analysis record
        analysis.bpm = res["bpm"]
        analysis.musical_key = res["musical_key"]
        analysis.key_confidence = res["key_confidence"]
        analysis.energy = res["energy"]
        analysis.beat_positions = json.dumps(res["beat_positions"])
        analysis.phrase_boundaries = json.dumps(res.get("phrase_boundaries", {}))
        analysis.vocal_activity = json.dumps(res.get("vocal_activity", {}))
        analysis.analysis_status = AnalysisStatus.COMPLETED

        # If track duration was missing or 0, update it
        if not track.duration or track.duration <= 0:
            track.duration = res["duration"]

        db.commit()
        logger.info("Successfully analyzed and saved track %d", track_id)

    except Exception as exc:
        logger.exception("Error analyzing track %d: %s", track_id, exc)
        try:
            analysis = db.query(TrackAnalysis).filter(TrackAnalysis.track_id == track_id).first()
            if analysis:
                analysis.analysis_status = AnalysisStatus.FAILED
                db.commit()
        except Exception:
            pass
    finally:
        db.close()


@router.post("/{track_id}/analyze", response_model=AnalysisQueuedResponse, status_code=202)
async def queue_analysis(
    track_id: int,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
) -> AnalysisQueuedResponse:
    """Queue audio analysis for a track.

    Runs asynchronous Librosa analysis in background, computing BPM, beat grid,
    musical key, and energy profile.

    Args:
        track_id: ID of the track to analyze.
        background_tasks: FastAPI background tasks runner.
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

    background_tasks.add_task(run_analysis_task, track_id)

    return AnalysisQueuedResponse(
        message="Analysis queued. Processing will complete in background.",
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


@router.get("/{track_id}/waveform", response_model=WaveformResponse)
async def get_waveform(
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
    audio_path = Path(track.file_path)
    if not audio_path.exists():
        raise HTTPException(status_code=404, detail="Audio file not found on disk.")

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

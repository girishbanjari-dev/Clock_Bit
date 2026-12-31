"""Analyzes imported songs one after another, away from the request threads.

FastAPI's background tasks share a thread pool with ordinary requests: a large
import would analyze dozens of songs at once and leave no thread to serve the app.
"""

import json
import logging
import queue
import threading

from app.audio_analysis.analyzer import analyze_track_audio
from app.audio_analysis.gate import heavy_audio_work
from app.audio_analysis.mix_profile import PROFILE_VERSION
from app.database.connection import SessionLocal
from app.database.models import AnalysisStatus, Track, TrackAnalysis
from app.services.track_service import delete_track_caches

logger = logging.getLogger(__name__)

_waiting: "queue.Queue[int]" = queue.Queue()
_queued: set[int] = set()
_state = threading.Lock()
_worker: threading.Thread | None = None


def submit(track_id: int) -> None:
    """Queue a track for analysis, unless it is already waiting."""
    global _worker
    with _state:
        if track_id in _queued:
            return
        _queued.add(track_id)
        _waiting.put(track_id)
        if _worker is None:
            _worker = threading.Thread(target=_work, name="track-analysis", daemon=True)
            _worker.start()


def songs_left() -> int:
    """How many songs are waiting or being analyzed."""
    return _waiting.unfinished_tasks


def wait_until_idle() -> None:
    """Block until every queued analysis has finished."""
    _waiting.join()


def _work() -> None:
    while True:
        track_id = _waiting.get()
        with _state:
            _queued.discard(track_id)
        try:
            analyze_track(track_id)
        except Exception:
            logger.exception("Analysis worker failed on track %d", track_id)
        finally:
            _waiting.task_done()


def analyze_track(track_id: int) -> None:
    """Analyze one track and store the results.

    Args:
        track_id: ID of the track to analyze.
    """
    db = SessionLocal()
    try:
        track = db.query(Track).filter(Track.id == track_id).first()
        if not track:
            logger.info("Track %d was deleted before it could be analyzed", track_id)
            return

        analysis = track.analysis
        if not analysis:
            analysis = TrackAnalysis(track_id=track_id)
            db.add(analysis)
        analysis.analysis_status = AnalysisStatus.PROCESSING
        db.commit()

        audio_path = track.audio_path
        if not audio_path.exists():
            logger.error("Audio file %s not found on disk", audio_path)
            analysis.analysis_status = AnalysisStatus.FAILED
            db.commit()
            return

        with heavy_audio_work:
            res = analyze_track_audio(audio_path, track_id, track.source_key)

        analysis.bpm = res["bpm"]
        analysis.musical_key = res["musical_key"]
        analysis.key_confidence = res["key_confidence"]
        analysis.energy = res["energy"]
        analysis.beat_positions = json.dumps(res["beat_positions"])
        analysis.phrase_boundaries = json.dumps(res.get("phrase_boundaries", {}))
        analysis.vocal_activity = json.dumps(res.get("vocal_activity", {}))
        analysis.profile_version = PROFILE_VERSION
        analysis.analysis_status = AnalysisStatus.COMPLETED

        # If track duration was missing or 0, update it
        if not track.duration or track.duration <= 0:
            track.duration = res["duration"]

        db.commit()
        logger.info("Successfully analyzed and saved track %d", track_id)

    except Exception:
        db.rollback()
        if db.query(Track.id).filter(Track.id == track_id).first():
            logger.exception("Error analyzing track %d", track_id)
            db.query(TrackAnalysis).filter(TrackAnalysis.track_id == track_id).update(
                {TrackAnalysis.analysis_status: AnalysisStatus.FAILED}
            )
            db.commit()
        else:
            # Its ID may be reused, so nothing about it may stay behind
            logger.info("Track %d was deleted while it was being analyzed", track_id)
            delete_track_caches(track_id)
    finally:
        db.close()

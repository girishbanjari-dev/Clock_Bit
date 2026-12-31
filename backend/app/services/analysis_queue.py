"""Analyzes imported songs one after another, away from the request threads.

FastAPI's background tasks share a thread pool with ordinary requests: a large
import would analyze dozens of songs at once and leave no thread to serve the app.
"""

import json
import logging
import threading
from collections import deque

from app.audio_analysis.analyzer import analyze_track_audio
from app.audio_analysis.gate import heavy_audio_work
from app.audio_analysis.mix_profile import PROFILE_VERSION
from app.database.connection import SessionLocal
from app.database.models import AnalysisStatus, Track, TrackAnalysis
from app.services.track_service import delete_track_caches

logger = logging.getLogger(__name__)

_waiting: deque[int] = deque()
_running: int | None = None
_changed = threading.Condition()
_worker: threading.Thread | None = None


def submit(track_id: int) -> None:
    """Queue a track for analysis, unless it is already waiting."""
    global _worker
    with _changed:
        if track_id in _waiting:
            return
        _waiting.append(track_id)
        if _worker is None:
            _worker = threading.Thread(target=_work, name="track-analysis", daemon=True)
            _worker.start()
        _changed.notify_all()


def move_to_front(track_ids: list[int]) -> None:
    """Analyze these tracks next, in this order. Those that are not waiting are ignored."""
    with _changed:
        for track_id in reversed(track_ids):
            if track_id in _waiting:
                _waiting.remove(track_id)
                _waiting.appendleft(track_id)


def finish_first(track_id: int, timeout: float) -> bool:
    """Have a track analyzed before all others, and wait for it.

    Returns:
        False if it was not done in time.
    """
    move_to_front([track_id])
    with _changed:
        return _changed.wait_for(lambda: track_id != _running and track_id not in _waiting, timeout)


def songs_left() -> int:
    """How many songs are waiting or being analyzed."""
    with _changed:
        return len(_waiting) + (_running is not None)


def wait_until_idle() -> None:
    """Block until every queued analysis has finished."""
    with _changed:
        _changed.wait_for(lambda: not _waiting and _running is None)


def _work() -> None:
    global _running
    while True:
        with _changed:
            _changed.wait_for(lambda: bool(_waiting))
            _running = track_id = _waiting.popleft()
        try:
            analyze_track(track_id)
        except Exception:
            logger.exception("Analysis worker failed on track %d", track_id)
        finally:
            with _changed:
                _running = None
                _changed.notify_all()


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

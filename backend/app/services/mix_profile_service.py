"""Keeps a mix profile, and the precise tempo it gives, for every track."""

import logging
import threading
from pathlib import Path
from typing import Any

from sqlalchemy.orm import Session

from app.audio_analysis.mix_profile import ensure_mix_profile, load_mix_profile
from app.database.connection import SessionLocal
from app.database.models import AnalysisStatus, Track, TrackAnalysis

logger = logging.getLogger(__name__)

# Decoding a whole song takes a lot of memory, so only one is analyzed at a time
_building = threading.Lock()


def get_mix_profile(track: Track, db: Session) -> dict[str, Any] | None:
    """Return a track's mix profile, building it and correcting its BPM if new."""
    path = Path(track.file_path)
    profile = load_mix_profile(track.id, path)
    if profile:
        return profile
    with _building:
        profile = ensure_mix_profile(track.id, path)
    if profile and profile["bpm"]:
        db.query(TrackAnalysis).filter(
            TrackAnalysis.track_id == track.id,
            TrackAnalysis.analysis_status == AnalysisStatus.COMPLETED,
        ).update({"bpm": profile["bpm"]})
        db.commit()
    return profile


def _prepare_library(stop: threading.Event) -> None:
    db = SessionLocal()
    try:
        for (track_id,) in db.query(Track.id).order_by(Track.id).all():
            if stop.is_set():
                return
            track = db.get(Track, track_id)  # May have been deleted meanwhile
            if track:
                get_mix_profile(track, db)
    except Exception:
        logger.exception("Preparing the library for AutoMix stopped early")
    finally:
        db.close()


def start_library_preparation() -> threading.Event:
    """Profile tracks imported before AutoMix existed, in the background.

    Returns:
        An event that stops the work when set.
    """
    stop = threading.Event()
    threading.Thread(target=_prepare_library, args=(stop,), name="automix-profiles", daemon=True).start()
    return stop

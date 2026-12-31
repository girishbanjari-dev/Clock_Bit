"""Keeps a mix profile, and the precise tempo it gives, for every track."""

import json
import logging
import threading
from dataclasses import dataclass
from typing import Any

from sqlalchemy.orm import Session

from app.audio_analysis.gate import heavy_audio_work
from app.audio_analysis.mix_profile import PROFILE_VERSION, ensure_mix_profile, load_mix_profile
from app.database.connection import SessionLocal
from app.database.models import AnalysisStatus, Track, TrackAnalysis
from app.services.cover_service import find_missing_covers

logger = logging.getLogger(__name__)


@dataclass
class PreparationProgress:
    """How far the background upgrade of the library has come."""

    total: int = 0
    done: int = 0

    @property
    def left(self) -> int:
        return max(0, self.total - self.done)


progress = PreparationProgress()


def get_mix_profile(track: Track, db: Session) -> dict[str, Any] | None:
    """Return a track's mix profile, building it if needed and updating its analysis."""
    profile = load_mix_profile(track.id, track.audio_path, track.source_key)
    if not profile:
        with heavy_audio_work:
            profile = ensure_mix_profile(track.id, track.audio_path, track.source_key)
    if profile:
        _update_analysis(track.id, profile, db)
    return profile


def _update_analysis(track_id: int, profile: dict[str, Any], db: Session) -> None:
    """Give a song that was analyzed by an older version the better results as well."""
    better = {
        "profile_version": profile["version"],
        "energy": profile["energy"]["energy"],
        "vocal_activity": json.dumps(profile["vocal_activity"]),
        "phrase_boundaries": json.dumps(profile["structure"]),
    }
    if profile["bpm"]:
        better["bpm"] = profile["bpm"]
    updated = (
        db.query(TrackAnalysis)
        .filter(
            TrackAnalysis.track_id == track_id,
            TrackAnalysis.analysis_status == AnalysisStatus.COMPLETED,
            TrackAnalysis.profile_version.is_distinct_from(profile["version"]),
        )
        .update(better, synchronize_session="fetch")
    )
    if updated:
        db.commit()


def cached_mix_profile(track: Track) -> dict[str, Any] | None:
    """Return a track's mix profile if there is one already, without analyzing anything."""
    return load_mix_profile(track.id, track.audio_path, track.source_key)


def _prepare_library(stop: threading.Event) -> None:
    db = SessionLocal()
    try:
        find_missing_covers(db, stop.is_set)
        # Newly imported songs are left to the analysis queue
        waiting = (
            db.query(TrackAnalysis.track_id)
            .filter(
                TrackAnalysis.analysis_status == AnalysisStatus.COMPLETED,
                TrackAnalysis.profile_version.is_distinct_from(PROFILE_VERSION),
            )
            .order_by(TrackAnalysis.track_id)
            .all()
        )
        progress.total, progress.done = len(waiting), 0
        for (track_id,) in waiting:
            if stop.is_set():
                return
            track = db.get(Track, track_id)  # May have been deleted meanwhile
            if track:
                get_mix_profile(track, db)
            progress.done += 1
    except Exception:
        logger.exception("Preparing the library for AutoMix stopped early")
    finally:
        progress.total = progress.done = 0
        db.close()


def start_library_preparation() -> threading.Event:
    """Bring songs analyzed by an older version up to date, in the background.

    Returns:
        An event that stops the work when set.
    """
    stop = threading.Event()
    threading.Thread(target=_prepare_library, args=(stop,), name="automix-profiles", daemon=True).start()
    return stop

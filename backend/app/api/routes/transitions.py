"""AutoMix AI — Intelligent Transition Planning & Scoring Endpoints."""

import logging
from typing import Any
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session, joinedload

from app.database.connection import get_db
from app.database.models import AnalysisStatus, Track, TrackAnalysis, TransitionHistory
from app.mixing.transition_planner import plan_transition
from app.services.mix_profile_service import cached_mix_profile
from app.services.vocal_timing import get_sung_spans
from app.mixing.shortlist import SongIndex, closest
from app.mixing.smart_shuffle import optimize_smart_shuffle
from app.mixing.shuffle_config import SmartShuffleSettings
from app.api.schemas.transitions import (
    TransitionPlanRequest,
    TransitionPlanResponse,
    CompatibilityItemResponse,
    TransitionHistoryCreate,
    TransitionHistoryResponse,
    TransitionRating,
    SmartShuffleRequest,
    SmartShuffleResponse,
    SmartShuffleItem,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/transitions", tags=["Transitions"])

# How many of the closest songs have their mix planned to rank them
MATCHES_PLANNED = 60


def _shuffle_candidate(track: Track, db: Session) -> dict[str, Any]:
    """Flatten a track and its analysis into the dict the shuffle engine scores.

    BPM, key and energy live on ``Track.analysis``; neutral defaults are used
    when a track has not been analyzed yet.
    """
    analysis = track.analysis
    profile = cached_mix_profile(track)
    return {
        "id": track.id,
        "title": track.title,
        "artist": track.artist,
        "album": track.album,
        "bpm": (analysis.bpm if analysis else None) or 120.0,
        "musical_key": (analysis.musical_key if analysis else None) or "8B",
        "key_confidence": (analysis.key_confidence if analysis else None) or 0.85,
        "energy": (analysis.energy if analysis else None) or 65.0,
        "phrase_boundaries": analysis.phrase_boundaries if analysis else None,
        "beat_positions": analysis.beat_positions if analysis else None,
        "mix_profile": profile,
        "sung": get_sung_spans(track, profile),
    }


@router.post("/plan", response_model=TransitionPlanResponse)
def get_transition_plan(
    payload: TransitionPlanRequest,
    db: Session = Depends(get_db),
) -> Any:
    """Generate an intelligent DJ transition plan between two tracks.

    Calculates:
        - 5-factor musical compatibility score (BPM, Key, Phrase, Energy, Vocal)
        - Tempo pitch matching ratio
        - Sample-accurate outro/intro phrase boundaries
        - Professional EQ automation curves (bass-swap, vocal ducking)
    """
    try:
        plan = plan_transition(
            db=db,
            from_track_id=payload.from_track_id,
            to_track_id=payload.to_track_id,
            style=payload.style,
            target_duration=payload.target_duration,
            beat_matching=payload.beat_matching,
            bass_management=payload.bass_management,
            vocal_protection=payload.vocal_protection,
            last_type=payload.last_type,
        )
        return plan
    except ValueError as err:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(err))
    except Exception as exc:
        logger.exception("Failed to plan transition: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="The mix between these songs could not be planned.",
        )


@router.get("/recommendations/{track_id}", response_model=list[CompatibilityItemResponse])
def get_track_recommendations(
    track_id: int,
    limit: int = Query(10, ge=1, le=100),
    db: Session = Depends(get_db),
) -> Any:
    """Rank all library tracks by harmonic and BPM compatibility with the specified track.

    Enables the DJ console to highlight top recommended next tracks for seamless mixing.
    """
    current_track = db.query(Track).filter(Track.id == track_id).first()
    if not current_track:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Track ID {track_id} not found.",
        )

    # Only rank tracks that are already analyzed: planning an unanalyzed track
    # would run the full audio pipeline inside this request.
    analyzed = (
        db.query(TrackAnalysis.track_id, TrackAnalysis.bpm, TrackAnalysis.musical_key, TrackAnalysis.energy)
        .join(TrackAnalysis.track)
        .filter(
            TrackAnalysis.track_id != track_id,
            TrackAnalysis.analysis_status == AnalysisStatus.COMPLETED,
            Track.missing.is_(False),
        )
        .all()
    )
    own = current_track.analysis
    closeness = SongIndex([(bpm, key, energy) for _, bpm, key, energy in analyzed]).closeness(
        own.bpm if own else None, own.musical_key if own else None, own.energy if own else None
    )
    shortlist = [analyzed[i].track_id for i in closest(closeness, max(MATCHES_PLANNED, 2 * limit))]
    candidates = db.query(Track).options(joinedload(Track.analysis), joinedload(Track.lyrics)).filter(Track.id.in_(shortlist)).all()
    results = []

    for cand in candidates:
        try:
            plan = plan_transition(
                db=db,
                from_track_id=track_id,
                to_track_id=cand.id,
                style="balanced",
                precise=False,
            )
            results.append(
                CompatibilityItemResponse(
                    track_id=cand.id,
                    title=cand.title,
                    artist=cand.artist,
                    bpm=cand.analysis.bpm,
                    camelot_key=plan["camelot_incoming"],
                    energy=cand.analysis.energy,
                    overall_score=plan["overall_score"],
                    rating=plan["rating"],
                    tempo_adjustment=plan["tempo_adjustment"],
                    recommendation=plan["recommendations"][1] if len(plan["recommendations"]) > 1 else "Compatible",
                )
            )
        except Exception:
            logger.exception("Could not score track %d against track %d", cand.id, track_id)

    # Sort descending by overall compatibility score
    results.sort(key=lambda x: x.overall_score, reverse=True)
    return results[:limit]


def _history_response(item: TransitionHistory) -> TransitionHistoryResponse:
    return TransitionHistoryResponse(
        id=item.id,
        from_track_id=item.from_track_id,
        from_track_title=item.from_track.title if item.from_track else f"Track {item.from_track_id}",
        to_track_id=item.to_track_id,
        to_track_title=item.to_track.title if item.to_track else f"Track {item.to_track_id}",
        transition_score=item.transition_score,
        transition_duration=item.transition_duration,
        transition_type=item.transition_type,
        user_rating=item.user_rating,
        created_at=item.created_at,
    )


@router.post("/history", response_model=TransitionHistoryResponse, status_code=status.HTTP_201_CREATED)
def record_transition_history(
    payload: TransitionHistoryCreate,
    db: Session = Depends(get_db),
) -> Any:
    """Record an executed transition event for playback history and analytics."""
    from_track = db.query(Track).filter(Track.id == payload.from_track_id).first()
    to_track = db.query(Track).filter(Track.id == payload.to_track_id).first()

    if not from_track or not to_track:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="One or both tracks not found.",
        )

    history_item = TransitionHistory(
        from_track_id=payload.from_track_id,
        to_track_id=payload.to_track_id,
        transition_score=payload.transition_score,
        transition_duration=payload.transition_duration,
        transition_type=payload.transition_type,
        user_rating=payload.user_rating,
    )
    db.add(history_item)
    db.commit()
    db.refresh(history_item)

    return _history_response(history_item)


@router.patch("/history/{history_id}", response_model=TransitionHistoryResponse)
def rate_transition(history_id: int, payload: TransitionRating, db: Session = Depends(get_db)) -> Any:
    """Rate a transition that was played, or take the rating back."""
    item = db.query(TransitionHistory).filter(TransitionHistory.id == history_id).first()
    if not item:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail=f"Transition with ID {history_id} not found."
        )
    item.user_rating = payload.user_rating
    db.commit()
    db.refresh(item)
    return _history_response(item)


@router.get("/history", response_model=list[TransitionHistoryResponse])
def get_transition_history(
    limit: int = Query(20, ge=1, le=200),
    db: Session = Depends(get_db),
) -> Any:
    """Retrieve recent transition history logs."""
    items = (
        db.query(TransitionHistory)
        .order_by(TransitionHistory.created_at.desc())
        .limit(limit)
        .all()
    )

    return [_history_response(item) for item in items]


@router.post("/smart-shuffle", response_model=SmartShuffleResponse)
def get_smart_shuffle_order(
    payload: SmartShuffleRequest,
    db: Session = Depends(get_db),
) -> Any:
    """Intelligently sort tracks by harmonic key compatibility and BPM proximity.

    Creates an unbroken harmonic and beat-matched progression for continuous playback.
    """
    track_ids = payload.track_ids
    if not track_ids:
        return SmartShuffleResponse(ordered_tracks=[])

    # Fetch track entities and analyses from database, preserving request order
    tracks = (
        db.query(Track)
        .options(joinedload(Track.analysis), joinedload(Track.lyrics))
        .filter(Track.id.in_(track_ids))
        .all()
    )
    track_map = {t.id: t for t in tracks}
    candidate_dicts = [_shuffle_candidate(track_map[tid], db) for tid in track_ids if tid in track_map]

    current_dict = None
    if payload.current_track_id:
        cur_track = db.query(Track).filter(Track.id == payload.current_track_id).first()
        if cur_track:
            current_dict = _shuffle_candidate(cur_track, db)

    custom_settings = SmartShuffleSettings(
        energy_preference=payload.energy_preference,  # type: ignore
        diversity_level=payload.diversity_level,      # type: ignore
        transition_duration=payload.transition_duration,
    )

    ordered = optimize_smart_shuffle(
        candidate_dicts,
        current_track=current_dict,
        recent_track_ids=payload.recent_track_ids,
        settings=custom_settings,
    )
    return SmartShuffleResponse(ordered_tracks=[SmartShuffleItem(**item) for item in ordered])

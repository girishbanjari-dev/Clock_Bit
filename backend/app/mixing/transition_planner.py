"""AutoMix AI — Master Transition Planner Engine.

Coordinates track retrieval, audio analysis synchronization, compatibility scoring,
phrase boundary alignment, and EQ automation curve generation.
"""

import json
import logging
from typing import Any

from sqlalchemy.orm import Session

from app.database.models import Track, TrackAnalysis, AnalysisStatus
from app.audio_analysis.analyzer import analyze_track_audio
from app.audio_analysis.gate import heavy_audio_work
from app.mixing.automix import (
    build_eq_automation,
    build_filter_automation,
    describe_blend,
    describe_vocals,
    plan_blend,
)
from app.mixing.blend_score import score_blend
from app.mixing.bpm_matcher import calculate_bpm_compatibility
from app.mixing.harmonic_matcher import calculate_harmonic_compatibility
from app.mixing.phrase_aligner import align_phrases
from app.mixing.energy_matcher import calculate_energy_compatibility
from app.mixing.vocal_matcher import calculate_vocal_compatibility
from app.mixing.transition_scorer import calculate_transition_score
from app.services import analysis_queue
from app.services.mix_profile_service import cached_mix_profile, get_mix_profile
from app.services.vocal_timing import get_sung_spans

logger = logging.getLogger(__name__)

# A mix is needed soon, but the song before it in line has to finish first
ANALYSIS_WAIT_SECONDS = 60.0

def _ensure_track_analyzed(track: Track, db: Session) -> dict[str, Any]:
    """Ensure track has an active analysis, running the pipeline if necessary."""
    analysis = db.query(TrackAnalysis).filter(TrackAnalysis.track_id == track.id).first()

    if analysis and analysis.analysis_status in (AnalysisStatus.PENDING, AnalysisStatus.PROCESSING):
        # On its way already, so it is not analyzed twice
        analysis_queue.finish_first(track.id, ANALYSIS_WAIT_SECONDS)
        db.refresh(analysis)

    if analysis and analysis.analysis_status == AnalysisStatus.COMPLETED and analysis.bpm:
        beat_positions = json.loads(analysis.beat_positions) if analysis.beat_positions else []
        phrase_boundaries = json.loads(analysis.phrase_boundaries) if analysis.phrase_boundaries else {}
        vocal_activity = json.loads(analysis.vocal_activity) if analysis.vocal_activity else {}
        duration = track.duration
        if not duration and beat_positions:
            duration = round(beat_positions[-1] + 2.0, 2)
        return {
            "bpm": analysis.bpm,
            "musical_key": analysis.musical_key,
            "key_confidence": analysis.key_confidence or 0.8,
            "energy": analysis.energy or 65.0,
            "beat_positions": beat_positions,
            "phrase_boundaries": phrase_boundaries,
            "vocal_activity": vocal_activity,
            "duration": duration or 180.0,
        }

    # Analyze now if file exists
    file_path = track.audio_path
    if not file_path.is_file():
        # Fallback estimates if audio file missing from disk
        return {
            "bpm": 120.0,
            "musical_key": "8B / C Maj",
            "key_confidence": 0.5,
            "energy": 65.0,
            "beat_positions": [],
            "phrase_boundaries": {},
            "vocal_activity": {},
            "duration": track.duration or 180.0,
        }

    try:
        with heavy_audio_work:
            results = analyze_track_audio(file_path=file_path, track_id=track.id, source=track.source_key)
        if not analysis:
            analysis = TrackAnalysis(track_id=track.id)
            db.add(analysis)

        analysis.bpm = results["bpm"]
        analysis.musical_key = results["musical_key"]
        analysis.key_confidence = results["key_confidence"]
        analysis.energy = results["energy"]
        analysis.beat_positions = json.dumps(results["beat_positions"])
        analysis.phrase_boundaries = json.dumps(results.get("phrase_boundaries", {}))
        analysis.vocal_activity = json.dumps(results.get("vocal_activity", {}))
        analysis.analysis_status = AnalysisStatus.COMPLETED
        db.commit()

        return {
            "bpm": results["bpm"],
            "musical_key": results["musical_key"],
            "key_confidence": results["key_confidence"],
            "energy": results["energy"],
            "beat_positions": results["beat_positions"],
            "phrase_boundaries": results.get("phrase_boundaries", {}),
            "vocal_activity": results.get("vocal_activity", {}),
            "duration": track.duration or results.get("duration", 180.0),
        }
    except Exception as exc:
        logger.error("Auto-analysis failed for track %d: %s", track.id, exc)
        return {
            "bpm": 120.0,
            "musical_key": "8B / C Maj",
            "key_confidence": 0.5,
            "energy": 65.0,
            "beat_positions": [],
            "phrase_boundaries": {},
            "vocal_activity": {},
            "duration": track.duration or 180.0,
        }


def plan_transition(
    db: Session,
    from_track_id: int,
    to_track_id: int,
    style: str = "balanced",
    target_duration: float | None = None,
    bass_management: bool = True,
    vocal_protection: bool = True,
    precise: bool = True,
    beat_matching: bool = True,
    last_type: str | None = None,
) -> dict[str, Any]:
    """Generate an intelligent, sample-accurate transition plan between two tracks.

    Args:
        db: SQLAlchemy database session.
        from_track_id: ID of the outgoing track.
        to_track_id: ID of the incoming track.
        style: Mixing aesthetic ('smooth', 'balanced', 'energetic').
        target_duration: Optional custom transition duration in seconds.
        bass_management: Whether to generate bass-swap EQ automation curves.
        vocal_protection: Whether to apply vocal anti-clash ducking.
        precise: Whether to line up the beats from the audio itself. Turned off
            when only scoring many pairs, as it may have to read both files;
            songs that are already profiled are still judged by their blend.
        beat_matching: Whether to line up beats and glide between the tempos.
        last_type: How the last mix was made, to vary where two ways fit.

    Returns:
        Complete transition plan dictionary with scores, cues, duration, and automation.
    """
    track_from = db.query(Track).filter(Track.id == from_track_id).first()
    if not track_from:
        raise ValueError(f"Outgoing track ID {from_track_id} not found.")

    track_to = db.query(Track).filter(Track.id == to_track_id).first()
    if not track_to:
        raise ValueError(f"Incoming track ID {to_track_id} not found.")

    if from_track_id == to_track_id:
        raise ValueError(f"Cannot plan transition between track ID {from_track_id} and itself.")

    analysis_from = _ensure_track_analyzed(track_from, db)
    analysis_to = _ensure_track_analyzed(track_to, db)

    profile_from = get_mix_profile(track_from, db) if precise else cached_mix_profile(track_from)
    profile_to = get_mix_profile(track_to, db) if precise else cached_mix_profile(track_to)
    for analysis, profile in ((analysis_from, profile_from), (analysis_to, profile_to)):
        if profile and profile["bpm"]:
            analysis["bpm"] = profile["bpm"]

    # 1. BPM Compatibility & Tempo Pitch Adjustment
    bpm_res = calculate_bpm_compatibility(
        analysis_from["bpm"],
        analysis_to["bpm"],
    )

    # 2. Harmonic Key Compatibility
    harmonic_res = calculate_harmonic_compatibility(
        analysis_from["musical_key"],
        analysis_to["musical_key"],
    )

    # 3. Phrase Alignment & Cue Selection
    structure_from = analysis_from.get("phrase_boundaries", {})
    structure_to = analysis_to.get("phrase_boundaries", {})
    outro_start = structure_from.get("outro_start") if isinstance(structure_from, dict) else None
    intro_end = structure_to.get("intro_end") if isinstance(structure_to, dict) else None
    vocal_from = analysis_from.get("vocal_activity", {})
    outgoing_vocal_segments = vocal_from.get("vocal_segments", []) if isinstance(vocal_from, dict) else []

    phrase_res = align_phrases(
        outgoing_beats=analysis_from["beat_positions"],
        outgoing_duration=analysis_from["duration"],
        incoming_beats=analysis_to["beat_positions"],
        incoming_duration=analysis_to["duration"],
        outgoing_bpm=analysis_from["bpm"],
        style=style,
        target_duration=target_duration,
        outgoing_outro_start=outro_start,
        incoming_intro_end=intro_end,
        outgoing_vocal_segments=outgoing_vocal_segments,
    )

    # 4. Energy Profile & Dynamics Flow
    energy_res = calculate_energy_compatibility(
        analysis_from["energy"],
        analysis_to["energy"],
        style=style,
    )

    # 5. Vocal Competition
    vocal_from = analysis_from.get("vocal_activity", {})
    vocal_to = analysis_to.get("vocal_activity", {})
    vocal_res = calculate_vocal_compatibility(
        outgoing_vocal_density=vocal_from.get("outro_vocal_prob", 0.15) if isinstance(vocal_from, dict) else 0.15,
        incoming_vocal_density=vocal_to.get("intro_vocal_prob", 0.20) if isinstance(vocal_to, dict) else 0.20,
        vocal_protection=vocal_protection,
    )

    # 6. Blend: bar-accurate when both files could be read, estimated otherwise
    if profile_from and profile_to:
        blend = plan_blend(
            profile_from,
            profile_to,
            harmonic_res["score"],
            style,
            target_duration,
            beat_matching,
            outgoing_vocals=get_sung_spans(track_from, profile_from),
            incoming_vocals=get_sung_spans(track_to, profile_to),
            avoid_vocals=vocal_protection,
            last_type=last_type,
        )
    else:
        duration = phrase_res["transition_duration"]
        blend = {
            "type": "soft_fade",
            "shape": "blend",
            "beat_matched": False,
            "beats": None,
            "outgoing_bpm": None,
            "incoming_bpm": None,
            "duration": duration,
            "outgoing_start_cue": phrase_res["outgoing_start_cue"],
            "incoming_start_cue": phrase_res["incoming_start_cue"],
            "swap_time": duration / 2.0,
            "swap_length": duration / 4.0,
        }

    # Judge the blend itself where there is one, rather than guessing from averages
    phrase_score, vocal_score = phrase_res["phrase_score"], vocal_res["score"]
    if profile_from and profile_to:
        phrase_score, vocal_score = score_blend(blend)

    # 7. Overall Composite Transition Score
    score_res = calculate_transition_score(
        bpm_score=bpm_res["score"],
        harmonic_score=harmonic_res["score"],
        phrase_score=phrase_score,
        energy_score=energy_res["score"],
        vocal_score=vocal_score,
    )

    # 8. EQ automation; when both songs may be sung at once, one singer is held back
    shared_vocals = blend.get("shared_vocals")
    may_clash = shared_vocals > 0 if shared_vocals is not None else vocal_res["vocal_clash_risk"] != "LOW"
    duck_vocals = vocal_protection and may_clash
    eq_automation = build_eq_automation(blend, bass_management, duck_vocals)
    if blend["type"] == "echo":
        eq_strategy = "No overlap, so both songs keep their full sound"
    elif bass_management:
        eq_strategy = "Only one song carries the bass at a time"
    else:
        eq_strategy = "Gentle mid and treble blend"

    # 9. Recommendations / DJ Tips
    recommendations = [
        bpm_res["explanation"],
        harmonic_res["explanation"],
        energy_res["explanation"],
        describe_blend(blend) if "tempo_gap" in blend else phrase_res["explanation"],
        f"Strategy: {eq_strategy}.",
    ]
    vocal_note = describe_vocals(blend) if vocal_protection else None
    if vocal_note:
        recommendations.append(vocal_note)

    return {
        "from_track_id": from_track_id,
        "from_track_title": track_from.title,
        "from_track_artist": track_from.artist,
        "to_track_id": to_track_id,
        "to_track_title": track_to.title,
        "to_track_artist": track_to.artist,
        "overall_score": score_res["overall_score"],
        "rating": score_res["rating"],
        "scores": score_res["breakdown"],
        "transition_type": blend["type"],
        "fade_shape": blend["shape"],
        "eq_strategy": eq_strategy,
        "duration": round(blend["duration"], 3),
        "outgoing_start_cue": round(blend["outgoing_start_cue"], 3),
        "incoming_start_cue": round(blend["incoming_start_cue"], 3),
        "tempo_adjustment": bpm_res["tempo_ratio"],
        "beat_matched": blend["beat_matched"],
        "beats": blend["beats"],
        "outgoing_bpm": blend["outgoing_bpm"],
        "incoming_bpm": blend["incoming_bpm"],
        "camelot_outgoing": harmonic_res["camelot_1"],
        "camelot_incoming": harmonic_res["camelot_2"],
        "eq_automation": eq_automation,
        "filter_automation": build_filter_automation(blend),
        "echo": blend.get("echo"),
        "loop": blend.get("loop"),
        "recommendations": recommendations,
    }

"""AutoMix AI — Master Transition Planner Engine.

Coordinates track retrieval, audio analysis synchronization, compatibility scoring,
phrase boundary alignment, and EQ automation curve generation.
"""

import json
import logging
from pathlib import Path
from typing import Any

from sqlalchemy.orm import Session

from app.database.models import Track, TrackAnalysis, AnalysisStatus
from app.audio_analysis.analyzer import analyze_track_audio
from app.mixing.bpm_matcher import calculate_bpm_compatibility
from app.mixing.harmonic_matcher import calculate_harmonic_compatibility
from app.mixing.phrase_aligner import align_phrases
from app.mixing.energy_matcher import calculate_energy_compatibility
from app.mixing.vocal_matcher import calculate_vocal_compatibility
from app.mixing.transition_scorer import calculate_transition_score

logger = logging.getLogger(__name__)

# Mid-range cut applied to whichever song should not be sung over the other
VOCAL_DUCK_DB = -9.0


def _ensure_track_analyzed(track: Track, db: Session) -> dict[str, Any]:
    """Ensure track has an active analysis, running the pipeline if necessary."""
    analysis = db.query(TrackAnalysis).filter(TrackAnalysis.track_id == track.id).first()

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
    file_path = Path(track.file_path)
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
        results = analyze_track_audio(file_path=file_path, track_id=track.id)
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

    # 6. Overall Composite Transition Score
    score_res = calculate_transition_score(
        bpm_score=bpm_res["score"],
        harmonic_score=harmonic_res["score"],
        phrase_score=phrase_res["phrase_score"],
        energy_score=energy_res["score"],
        vocal_score=vocal_res["score"],
    )

    # 7. Select Transition Strategy
    if bass_management and bpm_res["score"] >= 70.0:
        transition_type = "bass_swap"
        eq_strategy = "Professional Bass-Swap (Incoming low-cut swapped at mid-transition)"
    elif style == "energetic" and energy_res["delta"] > 15:
        transition_type = "energy_drop"
        eq_strategy = "High-Energy Drop with High-Pass Build"
    elif harmonic_res["score"] >= 85.0:
        transition_type = "smooth_blend"
        eq_strategy = "Harmonic Equal-Power Blend with Gentle Mid EQ"
    else:
        transition_type = "filter_fade"
        eq_strategy = "Filter Fade to Mask Harmonic Disparity"

    # 8. Generate EQ Automation Points
    duration = phrase_res["transition_duration"]
    eq_automation = []

    if transition_type == "bass_swap":
        # Professional 3-stage DJ bass swap:
        # Start: Deck A full bass (0dB), Deck B bass killed (-24dB)
        eq_automation.append({
            "time_offset": 0.0,
            "deck_a": {"low": 0.0, "mid": 0.0, "high": 0.0},
            "deck_b": {"low": -24.0, "mid": -3.0, "high": 0.0},
        })
        # Midpoint (The Drop / Bass Swap): swap basslines instantaneously to prevent mud
        mid_time = round(duration * 0.5, 2)
        eq_automation.append({
            "time_offset": mid_time,
            "deck_a": {"low": -24.0, "mid": -2.0, "high": 0.0},
            "deck_b": {"low": 0.0, "mid": 0.0, "high": 0.0},
        })
        # End: Deck A faded out, Deck B full
        eq_automation.append({
            "time_offset": duration,
            "deck_a": {"low": -24.0, "mid": -12.0, "high": -12.0},
            "deck_b": {"low": 0.0, "mid": 0.0, "high": 0.0},
        })
    else:
        # Smooth equal-power curve
        eq_automation.append({
            "time_offset": 0.0,
            "deck_a": {"low": 0.0, "mid": 0.0, "high": 0.0},
            "deck_b": {"low": -6.0, "mid": -3.0, "high": 0.0},
        })
        eq_automation.append({
            "time_offset": round(duration * 0.5, 2),
            "deck_a": {"low": -3.0, "mid": -3.0, "high": 0.0},
            "deck_b": {"low": -3.0, "mid": 0.0, "high": 0.0},
        })
        eq_automation.append({
            "time_offset": duration,
            "deck_a": {"low": -24.0, "mid": -24.0, "high": -24.0},
            "deck_b": {"low": 0.0, "mid": 0.0, "high": 0.0},
        })

    # Vocal guard: when both songs have vocals, keep one singer back at a time
    if vocal_protection and vocal_res["vocal_clash_risk"] != "LOW":
        opening, midpoint = eq_automation[0], eq_automation[1]
        opening["deck_b"]["mid"] = min(opening["deck_b"]["mid"], VOCAL_DUCK_DB)
        midpoint["deck_a"]["mid"] = min(midpoint["deck_a"]["mid"], VOCAL_DUCK_DB)

    # 9. Recommendations / DJ Tips
    recommendations = [
        bpm_res["explanation"],
        harmonic_res["explanation"],
        energy_res["explanation"],
        phrase_res["explanation"],
        f"Strategy: {eq_strategy}.",
    ]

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
        "transition_type": transition_type,
        "eq_strategy": eq_strategy,
        "duration": duration,
        "outgoing_start_cue": phrase_res["outgoing_start_cue"],
        "incoming_start_cue": phrase_res["incoming_start_cue"],
        "tempo_adjustment": bpm_res["tempo_ratio"],
        "camelot_outgoing": harmonic_res["camelot_1"],
        "camelot_incoming": harmonic_res["camelot_2"],
        "eq_automation": eq_automation,
        "recommendations": recommendations,
    }

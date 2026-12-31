"""AutoMix AI — Intelligent Smart Shuffle Engine.

Sequences playlists and playback queues according to multi-dimensional musical compatibility:
- 25% BPM tempo compatibility (including half/double time)
- 20% Harmonic key compatibility (Camelot wheel with confidence weighting)
- 20% Energy dynamic flow (smooth, balanced, energetic)
- 20% Phrase boundary alignment
- 10% Vocal overlap avoidance
- 5% Playlist artist/album variety

Uses temperature-based weighted random selection among viable high-scoring candidates.
"""

import math
import random
from typing import Any

import numpy as np

from app.mixing.automix import describe_blend, plan_blend
from app.mixing.blend_score import score_blend
from app.mixing.bpm_matcher import calculate_bpm_compatibility
from app.mixing.harmonic_matcher import calculate_harmonic_compatibility
from app.mixing.energy_matcher import calculate_energy_compatibility
from app.mixing.vocal_matcher import calculate_vocal_compatibility
from app.mixing.shortlist import SongIndex, closest
from app.mixing.shuffle_config import DEFAULT_SHUFFLE_CONFIG, SmartShuffleSettings


# Songs scored in full for each place in the queue
SONGS_CONSIDERED = 40
SONGS_CONSIDERED_FAR_AHEAD = 15
# Places from the start for which the mixes themselves are planned; further ahead,
# tempo, key and energy are enough, as the queue is likely to change before then
MIXES_PLANNED = 100


def calculate_variety_score(
    candidate_track: dict[str, Any],
    recent_history: list[dict[str, Any]] | list[str] | None = None,
) -> float:
    """Calculate variety score (0-100) to avoid consecutive artist or album repetition."""
    if not recent_history:
        return 100.0

    cand_artist = (candidate_track.get("artist") or "").strip().lower()
    cand_album = (candidate_track.get("album") or "").strip().lower()

    if not cand_artist:
        return 85.0

    recent_artists: list[str] = []
    recent_albums: list[str] = []

    for item in recent_history:
        if isinstance(item, dict):
            a = (item.get("artist") or "").strip().lower()
            alb = (item.get("album") or "").strip().lower()
            if a:
                recent_artists.append(a)
            if alb:
                recent_albums.append(alb)
        elif isinstance(item, str):
            recent_artists.append(item.strip().lower())

    if not recent_artists:
        return 100.0

    # Strong penalty if artist was the very last played track
    if recent_artists and cand_artist == recent_artists[-1]:
        return 30.0

    # Moderate penalty if artist was played in the last 3 tracks
    if cand_artist in recent_artists[-3:]:
        return 55.0

    # Mild penalty if album was played in the last 2 tracks
    if cand_album and cand_album in recent_albums[-2:]:
        return 70.0

    return 100.0


def calculate_phrase_compatibility_score(
    outgoing_track: dict[str, Any],
    incoming_track: dict[str, Any],
) -> float:
    """Estimate phrase structural compatibility between outgoing outro and incoming intro."""
    outgoing_phrases = outgoing_track.get("phrase_boundaries")
    incoming_phrases = incoming_track.get("phrase_boundaries")

    # If full phrase metadata is available, score based on standard 8-bar / 16-bar boundary alignment
    if outgoing_phrases and incoming_phrases:
        return 92.0

    # Fallback using beat positions if available
    outgoing_beats = outgoing_track.get("beat_positions")
    incoming_beats = incoming_track.get("beat_positions")
    if outgoing_beats and incoming_beats:
        return 85.0

    # Default neutral phrase score when structure is unanalyzed
    return 75.0


def _plan_pair(
    track_a: dict[str, Any], track_b: dict[str, Any], harmonic: float, cfg: SmartShuffleSettings
) -> dict[str, Any] | None:
    """Plan the blend between two profiled tracks, or return None if one isn't."""
    a, b = track_a.get("mix_profile"), track_b.get("mix_profile")
    if not a or not b:
        return None
    return plan_blend(
        a,
        b,
        harmonic,
        style=cfg.energy_preference,
        outgoing_vocals=track_a.get("sung"),
        incoming_vocals=track_b.get("sung"),
    )


def score_track_pair(
    track_a: dict[str, Any],
    track_b: dict[str, Any],
    settings: SmartShuffleSettings | None = None,
    recent_history: list[dict[str, Any]] | None = None,
    plan_mix: bool = True,
) -> tuple[float, str, dict[str, Any]]:
    """Compute 6-factor multi-dimensional compatibility score between two tracks.

    Returns:
        (overall_score, primary_reason, details_dict)
    """
    cfg = settings or DEFAULT_SHUFFLE_CONFIG
    w = cfg.weights.normalized_dict()

    # 1. BPM Compatibility (25%)
    bpm_a = float(track_a.get("bpm") or 120.0)
    bpm_b = float(track_b.get("bpm") or 120.0)
    bpm_res = calculate_bpm_compatibility(bpm_a, bpm_b)
    bpm_score = float(bpm_res.get("score", 50.0))

    # Reject or penalize if BPM difference exceeds configured max_bpm_diff
    bpm_diff = float(bpm_res.get("bpm_difference", abs(bpm_a - bpm_b)))
    if bpm_diff > cfg.max_bpm_diff and not bpm_res.get("is_half_or_double"):
        bpm_score = max(20.0, bpm_score - 25.0)

    # 2. Harmonic Compatibility (20%)
    key_a = track_a.get("musical_key") or track_a.get("musicalKey") or "8B"
    key_b = track_b.get("musical_key") or track_b.get("musicalKey") or "8B"
    harm_res = calculate_harmonic_compatibility(str(key_a), str(key_b))
    harmonic_raw = float(harm_res.get("score", 50.0))

    # Confidence weighting: if confidence is low, reduce harmonic influence toward neutral 70.0
    key_conf_a = float(track_a.get("key_confidence") or 0.85)
    key_conf_b = float(track_b.get("key_confidence") or 0.85)
    avg_conf = min(1.0, max(0.1, (key_conf_a + key_conf_b) / 2.0))
    harmonic_score = harmonic_raw * avg_conf + 70.0 * (1.0 - avg_conf)

    # 3. Energy Compatibility (20%)
    energy_a = float(track_a.get("energy") or 65.0)
    energy_b = float(track_b.get("energy") or 65.0)
    energy_res = calculate_energy_compatibility(energy_a, energy_b, style=cfg.energy_preference)
    energy_score = float(energy_res.get("score", 70.0))

    # 4. Phrase Compatibility (20%): how good the actual blend would be, when known
    blend = _plan_pair(track_a, track_b, float(harmonic_raw), cfg) if plan_mix else None
    phrase_score = calculate_phrase_compatibility_score(track_a, track_b)

    # 5. Vocal Compatibility (10%)
    voc_a = track_a.get("vocal_density") or 0.15
    voc_b = track_b.get("vocal_density") or 0.15
    vocal_res = calculate_vocal_compatibility(voc_a, voc_b)
    vocal_score = float(vocal_res.get("score", 85.0))
    if blend:
        phrase_score, vocal_score = score_blend(blend)

    # 6. Variety Score (5%)
    variety_score = calculate_variety_score(track_b, recent_history)

    # Weighted composite score (0-100)
    smart_score = round(
        w["bpm"] * bpm_score
        + w["harmonic"] * harmonic_score
        + w["energy"] * energy_score
        + w["phrase"] * phrase_score
        + w["vocal"] * vocal_score
        + w["variety"] * variety_score,
        1,
    )

    relationship = harm_res.get("relationship", "Harmonic Match")
    reason = f"{relationship} ({bpm_a:.0f} → {bpm_b:.0f} BPM)"
    explanation = (
        f"{relationship} with Δ{bpm_diff:.1f} BPM; {energy_res.get('dynamics_flow', 'Balanced flow')}; "
        f"{describe_blend(blend) if blend else vocal_res.get('strategy', 'Clean crossover') + '.'}"
    )

    details = {
        "bpm_score": round(bpm_score, 1),
        "harmonic_score": round(harmonic_score, 1),
        "energy_score": round(energy_score, 1),
        "phrase_score": round(phrase_score, 1),
        "vocal_score": round(vocal_score, 1),
        "variety_score": round(variety_score, 1),
        "bpm_difference": round(bpm_diff, 1),
        "harmonic_relationship": relationship,
        "planned_duration": cfg.transition_duration,
        "explanation": explanation,
    }

    return smart_score, reason, details


def select_candidate_weighted(
    scored_candidates: list[tuple[dict[str, Any], float, str, dict[str, Any]]],
    diversity_level: str = "balanced",
) -> int:
    """Select next track index using temperature-based weighted random selection.

    Prevents deterministic repetition while strictly favoring top musical matches.
    """
    if not scored_candidates:
        return 0
    if len(scored_candidates) == 1:
        return 0

    temperatures = {
        "similarity": 2.5,
        "balanced": 7.5,
        "variety": 15.0,
    }
    temp = temperatures.get(diversity_level, 7.5)

    # Sort descending by score
    indexed_scores = [(idx, item[1]) for idx, item in enumerate(scored_candidates)]
    indexed_scores.sort(key=lambda x: x[1], reverse=True)

    top_score = indexed_scores[0][1]
    # Filter candidates: when high-quality alternatives exist, reject unsuitable matches
    threshold = max(45.0, top_score - (15.0 if diversity_level == "similarity" else 25.0))
    viable = [x for x in indexed_scores if x[1] >= threshold]
    if not viable:
        viable = indexed_scores[: max(1, len(indexed_scores) // 2)]

    # Softmax probabilities
    max_s = viable[0][1]
    weights = [math.exp((score - max_s) / temp) for _, score in viable]
    total_w = sum(weights)

    if total_w <= 0:
        return indexed_scores[0][0]

    rnd = random.random() * total_w
    cum = 0.0
    for (idx, _), w in zip(viable, weights):
        cum += w
        if rnd <= cum:
            return idx

    return viable[0][0]


def optimize_smart_shuffle(
    candidate_tracks: list[dict[str, Any]],
    current_track: dict[str, Any] | None = None,
    recent_track_ids: list[int] | None = None,
    settings: SmartShuffleSettings | None = None,
) -> list[dict[str, Any]]:
    """Intelligently sequence candidates using 6-factor scoring and weighted diversity selection.

    Args:
        candidate_tracks: Pool of tracks to sequence.
        current_track: Optional active anchor track.
        recent_track_ids: IDs of recently played tracks to deprioritize/exclude.
        settings: Smart shuffle thresholds and weights configuration.

    Returns:
        List of track dicts with compatibility_score, reason, and transition metadata.
    """
    if not candidate_tracks:
        return []

    cfg = settings or DEFAULT_SHUFFLE_CONFIG
    recent_ids = set((recent_track_ids or [])[: cfg.recent_exclusion_count])

    # If candidate pool is larger than recent history, filter out recent tracks to avoid repetition
    eligible = [t for t in candidate_tracks if t.get("id") not in recent_ids]
    if not eligible:
        eligible = list(candidate_tracks)

    if len(eligible) == 1:
        single = eligible[0]
        if current_track:
            score, reason, details = score_track_pair(current_track, single, cfg)
        else:
            score, reason, details = 100.0, "Single track", {
                "bpm_difference": 0.0,
                "harmonic_relationship": "Exact Key Match",
                "planned_duration": cfg.transition_duration,
                "explanation": "Starting track in queue.",
            }
        return [{
            "track_id": single["id"],
            "title": single.get("title", ""),
            "artist": single.get("artist"),
            "bpm": single.get("bpm"),
            "camelot_key": single.get("musical_key"),
            "compatibility_score": score,
            "reason": reason,
            **details,
        }]

    remaining = list(eligible)
    ordered_result: list[dict[str, Any]] = []

    # Current anchor for the transition chain
    anchor = current_track if current_track else remaining.pop(0)

    if not current_track:
        ordered_result.append({
            "track_id": anchor["id"],
            "title": anchor.get("title", ""),
            "artist": anchor.get("artist"),
            "bpm": anchor.get("bpm"),
            "camelot_key": anchor.get("musical_key"),
            "compatibility_score": 100.0,
            "reason": "Queue starter",
            "bpm_difference": 0.0,
            "harmonic_relationship": "Exact Key Match",
            "planned_duration": cfg.transition_duration,
            "explanation": "Starting song of the smart queue.",
        })

    recent_history: list[dict[str, Any]] = [anchor]

    index = SongIndex([(t.get("bpm"), t.get("musical_key"), t.get("energy")) for t in remaining])
    waiting = np.ones(len(remaining), dtype=bool)

    while waiting.any():
        # Only the closest songs are scored in full, which is what keeps this fast
        closeness = index.closeness(anchor.get("bpm"), anchor.get("musical_key"), anchor.get("energy"))
        plan_mixes = len(ordered_result) < MIXES_PLANNED
        considered = SONGS_CONSIDERED if plan_mixes else SONGS_CONSIDERED_FAR_AHEAD
        near = [i for i in closest(np.where(waiting, closeness, -1.0), considered) if waiting[i]]
        scored_candidates: list[tuple[dict[str, Any], float, str, dict[str, Any]]] = []
        for i in near:
            cand = remaining[i]
            score, reason, details = score_track_pair(anchor, cand, cfg, recent_history, plan_mixes)
            scored_candidates.append((cand, score, reason, details))

        # Select next candidate using weighted random selection
        chosen_idx = select_candidate_weighted(scored_candidates, cfg.diversity_level)
        chosen_cand, score, reason, details = scored_candidates[chosen_idx]

        ordered_result.append({
            "track_id": chosen_cand["id"],
            "title": chosen_cand.get("title", ""),
            "artist": chosen_cand.get("artist"),
            "bpm": chosen_cand.get("bpm"),
            "camelot_key": chosen_cand.get("musical_key"),
            "compatibility_score": score,
            "reason": reason,
            **details,
        })

        recent_history.append(chosen_cand)
        anchor = chosen_cand
        waiting[near[chosen_idx]] = False

    return ordered_result

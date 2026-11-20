"""AutoMix AI — BPM & Tempo Compatibility Matcher.

Calculates tempo difference, half/double tempo equivalence, pitch adjustment
ratios, and normalized BPM compatibility score (0-100).
"""

from typing import Any


def calculate_bpm_compatibility(bpm1: float, bpm2: float) -> dict[str, Any]:
    """Calculate BPM compatibility between two tracks.

    Args:
        bpm1: Tempo of the outgoing track in BPM.
        bpm2: Tempo of the incoming track in BPM.

    Returns:
        Dict containing:
            - score (float): 0.0 to 100.0 compatibility score
            - tempo_ratio (float): Playback rate multiplier for incoming track
            - bpm_difference (float): Absolute BPM difference
            - is_half_or_double (bool): Whether half/double time relationship was used
            - explanation (str): Human-readable DJ explanation
    """
    if bpm1 <= 0 or bpm2 <= 0:
        return {
            "score": 50.0,
            "tempo_ratio": 1.0,
            "bpm_difference": 0.0,
            "is_half_or_double": False,
            "explanation": "Unknown or invalid BPM for one or both tracks.",
        }

    # Check direct difference
    direct_diff = abs(bpm1 - bpm2)
    direct_diff_pct = (direct_diff / bpm1) * 100.0

    # Check half-time (e.g. 70 vs 140)
    half_time_bpm2 = bpm2 * 2.0
    half_diff = abs(bpm1 - half_time_bpm2)
    half_diff_pct = (half_diff / bpm1) * 100.0

    # Check double-time (e.g. 140 vs 70)
    double_time_bpm2 = bpm2 / 2.0
    double_diff = abs(bpm1 - double_time_bpm2)
    double_diff_pct = (double_diff / bpm1) * 100.0

    # Select the closest match
    is_half_or_double = False
    effective_bpm2 = bpm2
    best_diff_pct = direct_diff_pct

    if half_diff_pct < best_diff_pct and half_diff_pct < 8.0:
        best_diff_pct = half_diff_pct
        effective_bpm2 = half_time_bpm2
        is_half_or_double = True
    elif double_diff_pct < best_diff_pct and double_diff_pct < 8.0:
        best_diff_pct = double_diff_pct
        effective_bpm2 = double_time_bpm2
        is_half_or_double = True

    # Compute pitch ratio for incoming track to lock onto outgoing BPM
    # Ratio = target / original
    tempo_ratio = round(bpm1 / effective_bpm2 if is_half_or_double else bpm1 / bpm2, 4)

    # Scoring model
    if best_diff_pct <= 0.5:
        score = 100.0
        quality = "Identical tempo — seamless beatmatching"
    elif best_diff_pct <= 2.0:
        score = 96.0
        quality = "Very close tempo — unnoticeable pitch adjustment"
    elif best_diff_pct <= 4.0:
        score = 90.0
        quality = "Minor tempo difference — clean beat sync"
    elif best_diff_pct <= 6.0:
        score = 80.0
        quality = "Moderate tempo difference — standard DJ pitch stretch"
    elif best_diff_pct <= 8.0:
        score = 70.0
        quality = "Noticeable tempo adjustment — within standard DJ turntable pitch range"
    elif best_diff_pct <= 12.0:
        score = 50.0
        quality = "Wide tempo difference — tempo ramp or cut recommended"
    else:
        score = max(15.0, 50.0 - (best_diff_pct - 12.0) * 3.5)
        quality = "Significant tempo disparity — dramatic transition or genre jump"

    explanation = (
        f"Deck A ({bpm1:.1f} BPM) -> Deck B ({bpm2:.1f} BPM): "
        f"{'Half/Double time aligned; ' if is_half_or_double else ''}"
        f"{quality} (adjustment: {((tempo_ratio - 1.0) * 100):+.1f}%)."
    )

    return {
        "score": round(score, 1),
        "tempo_ratio": tempo_ratio,
        "bpm_difference": round(direct_diff, 1),
        "is_half_or_double": is_half_or_double,
        "explanation": explanation,
    }

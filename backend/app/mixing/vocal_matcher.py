"""AutoMix AI — Vocal Competition & Vocal Protection Engine.

Evaluates vocal presence during the transition window to prevent overlapping
lead vocals from clashing, and plans mid-range vocal EQ carving.
"""

from typing import Any


def calculate_vocal_compatibility(
    outgoing_vocal_density: float | None = None,
    incoming_vocal_density: float | None = None,
    vocal_protection: bool = True,
) -> dict[str, Any]:
    """Calculate vocal competition score and recommend vocal EQ strategy.

    Args:
        outgoing_vocal_density: Estimated vocal probability (0.0 - 1.0) during outro.
        incoming_vocal_density: Estimated vocal probability (0.0 - 1.0) during intro.
        vocal_protection: Whether automatic vocal protection EQ should be enabled.

    Returns:
        Dict containing:
            - score (float): 0.0 to 100.0 vocal compatibility
            - vocal_clash_risk (str): 'LOW', 'MEDIUM', 'HIGH'
            - strategy (str): Recommended vocal EQ handling
            - explanation (str): DJ vocal summary
    """
    # Defaults assume typical song structure (instrumental outro + instrumental intro)
    d1 = outgoing_vocal_density if outgoing_vocal_density is not None else 0.15
    d2 = incoming_vocal_density if incoming_vocal_density is not None else 0.20

    combined_vocal_overlap = d1 * d2

    if combined_vocal_overlap < 0.08:
        score = 96.0
        vocal_clash_risk = "LOW"
        strategy = "Clean Instrumental Crossover"
        explanation = "Both tracks have minimal vocal activity during the transition window — clean crossover."
    elif combined_vocal_overlap < 0.25:
        score = 85.0
        vocal_clash_risk = "MEDIUM"
        strategy = "Mid-Range Vocal Ducking"
        explanation = "Minor vocal overlap detected; automatic mid-range EQ dip (-3dB) recommended to preserve vocal clarity."
    else:
        score = 65.0
        vocal_clash_risk = "HIGH"
        strategy = "Vocal Protection Swap"
        explanation = "Both tracks feature vocal presence during transition; vocal protection swap isolates incoming vocals."

    if not vocal_protection:
        explanation += " (Vocal protection disabled by user)."

    return {
        "score": score,
        "vocal_clash_risk": vocal_clash_risk,
        "strategy": strategy,
        "explanation": explanation,
    }

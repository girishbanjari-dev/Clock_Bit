"""AutoMix AI — Energy & Dynamics Matching Engine.

Analyzes energy levels (0-100 scale based on RMS, spectral centroid, and spectral flux)
to match dancefloor momentum and prevent jarring volume/intensity disparities.
"""

from typing import Any


def calculate_energy_compatibility(
    energy1: float | None,
    energy2: float | None,
    style: str = "balanced",
) -> dict[str, Any]:
    """Calculate energy compatibility and flow trajectory between two tracks.

    Args:
        energy1: Energy rating (0-100) of outgoing track.
        energy2: Energy rating (0-100) of incoming track.
        style: Mixing style ('smooth', 'balanced', 'energetic').

    Returns:
        Dict containing:
            - score (float): 0.0 to 100.0
            - delta (float): Difference (energy2 - energy1)
            - dynamics_flow (str): Momentum flow description
            - explanation (str): DJ dynamics advice
    """
    e1 = energy1 if energy1 is not None else 65.0
    e2 = energy2 if energy2 is not None else 65.0

    delta = round(e2 - e1, 1)
    abs_delta = abs(delta)

    if style == "energetic":
        # In energetic mode, building energy (positive delta) is rewarded
        if 0 <= delta <= 25:
            score = 98.0
            dynamics_flow = "Ascending Energy Build"
            explanation = f"Positive energy lift (+{delta:.1f}%) — excites dancefloor momentum into drop."
        elif abs_delta <= 15:
            score = 92.0
            dynamics_flow = "High-Energy Continuity"
            explanation = f"Sustained peak intensity (Δ {delta:+.1f}%) — maintains consistent dancefloor drive."
        elif delta > 25:
            score = 80.0
            dynamics_flow = "Dramatic Intensity Surge"
            explanation = f"Substantial energy surge (+{delta:.1f}%) — punchy impact on crossover."
        else:
            score = max(40.0, 85.0 - abs_delta * 1.5)
            dynamics_flow = "Cool-Down Drop"
            explanation = f"Energy decrease ({delta:+.1f}%) — dynamic breather section."
    elif style == "smooth":
        # In smooth mode, minimal energy difference is prioritized
        if abs_delta <= 8.0:
            score = 100.0
            dynamics_flow = "Harmonious Energy Parity"
            explanation = f"Near-identical intensity (Δ {delta:+.1f}%) — completely imperceptible transition."
        elif abs_delta <= 18.0:
            score = 88.0
            dynamics_flow = "Subtle Momentum Glide"
            explanation = f"Gentle intensity shift (Δ {delta:+.1f}%) — comfortable listening flow."
        else:
            score = max(35.0, 90.0 - abs_delta * 1.8)
            dynamics_flow = "Perceptible Dynamic Contrast"
            explanation = f"Noticeable energy change (Δ {delta:+.1f}%) — gradual EQ contour recommended."
    else:  # balanced
        if abs_delta <= 12.0:
            score = 96.0
            dynamics_flow = "Balanced Momentum Continuity"
            explanation = f"Balanced energy match (Δ {delta:+.1f}%) — natural transition flow."
        elif 0 < delta <= 22.0:
            score = 90.0
            dynamics_flow = "Moderate Energy Lift"
            explanation = f"Pleasant upward momentum (+{delta:.1f}%) — keeps audience engaged."
        elif abs_delta <= 25.0:
            score = 82.0
            dynamics_flow = "Controlled Intensity Shift"
            explanation = f"Moderate intensity difference (Δ {delta:+.1f}%) — well within normal mixing tolerance."
        else:
            score = max(30.0, 85.0 - abs_delta * 1.6)
            dynamics_flow = "High Dynamic Contrast"
            explanation = f"Wide energy disparity (Δ {delta:+.1f}%) — frequency-aware crossfading recommended."

    return {
        "score": round(score, 1),
        "delta": delta,
        "dynamics_flow": dynamics_flow,
        "explanation": explanation,
    }

"""AutoMix AI — Composite Transition Scoring Engine.

Combines the 5 core music compatibility dimensions according to the AutoMix formula:
    Transition Score = 25% BPM + 20% Harmonic + 25% Phrase + 15% Energy + 15% Vocal
"""

from typing import Any


def calculate_transition_score(
    bpm_score: float,
    harmonic_score: float,
    phrase_score: float,
    energy_score: float,
    vocal_score: float,
) -> dict[str, Any]:
    """Calculate the overall transition compatibility score and rating category.

    Args:
        bpm_score: 0.0 to 100.0 score from BPM matcher (weight: 25%)
        harmonic_score: 0.0 to 100.0 score from harmonic matcher (weight: 20%)
        phrase_score: 0.0 to 100.0 score from phrase aligner (weight: 25%)
        energy_score: 0.0 to 100.0 score from energy matcher (weight: 15%)
        vocal_score: 0.0 to 100.0 score from vocal matcher (weight: 15%)

    Returns:
        Dict containing:
            - overall_score (float): 0.0 to 100.0
            - rating (str): 'EXCELLENT', 'GREAT', 'GOOD', 'FAIR', 'POOR'
            - breakdown: Dict with individual scores and their weights
    """
    w_bpm = 0.25
    w_harmonic = 0.20
    w_phrase = 0.25
    w_energy = 0.15
    w_vocal = 0.15

    overall = (
        (bpm_score * w_bpm)
        + (harmonic_score * w_harmonic)
        + (phrase_score * w_phrase)
        + (energy_score * w_energy)
        + (vocal_score * w_vocal)
    )

    overall = round(max(0.0, min(100.0, overall)), 1)

    if overall >= 90.0:
        rating = "EXCELLENT"
    elif overall >= 80.0:
        rating = "GREAT"
    elif overall >= 70.0:
        rating = "GOOD"
    elif overall >= 55.0:
        rating = "FAIR"
    else:
        rating = "POOR"

    return {
        "overall_score": overall,
        "rating": rating,
        "breakdown": {
            "bpm_score": round(bpm_score, 1),
            "harmonic_score": round(harmonic_score, 1),
            "phrase_score": round(phrase_score, 1),
            "energy_score": round(energy_score, 1),
            "vocal_score": round(vocal_score, 1),
        },
    }

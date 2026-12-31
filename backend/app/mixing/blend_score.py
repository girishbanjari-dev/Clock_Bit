"""Rates a planned blend, for ranking which song should follow which."""

from typing import Any

# How seamless each kind of transition sounds when it works out
TYPE_SCORES = {"bass_swap": 90.0, "breakdown": 90.0, "filter": 75.0, "echo": 75.0, "loop": 85.0, "soft_fade": 60.0}
ON_PHRASE_BONUS = 10.0
FADED_VOCALS_PENALTY = 15.0
SHARED_VOCALS_PENALTY = 25.0
# Used when nothing is known about the singing
NEUTRAL_VOCAL_SCORE = 80.0


def score_blend(blend: dict[str, Any]) -> tuple[float, float]:
    """Return how well the blend fits the music, and how well it treats the singing (0-100)."""
    fit = TYPE_SCORES[blend["type"]] + (ON_PHRASE_BONUS if blend.get("on_phrase") else 0.0)
    faded, shared = blend.get("faded_vocals"), blend.get("shared_vocals")
    if faded is None:
        return fit, NEUTRAL_VOCAL_SCORE
    lost = FADED_VOCALS_PENALTY * faded + SHARED_VOCALS_PENALTY * (shared or 0.0)
    return fit, max(0.0, 100.0 - lost)

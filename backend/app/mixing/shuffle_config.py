"""AutoMix AI — Central Smart Shuffle Configuration & Compatibility Weights.

Defines configurable weights for the 6-factor Smart Shuffle formula and
operational thresholds for harmonic mixing, tempo adjustments, and diversity.
"""

from dataclasses import dataclass, field
from typing import Literal


@dataclass
class ShuffleWeights:
    """Configurable weights for the multi-factor smart shuffle score.

    Default baseline:
    - 25% BPM compatibility
    - 20% Harmonic compatibility
    - 20% Energy compatibility
    - 20% Phrase compatibility
    - 10% Vocal compatibility
    - 5% Variety score
    """

    bpm: float = 0.25
    harmonic: float = 0.20
    energy: float = 0.20
    phrase: float = 0.20
    vocal: float = 0.10
    variety: float = 0.05

    def normalized_dict(self) -> dict[str, float]:
        """Return weights normalized so their sum is exactly 1.0."""
        total = self.bpm + self.harmonic + self.energy + self.phrase + self.vocal + self.variety
        if total <= 0:
            return {
                "bpm": 0.25,
                "harmonic": 0.20,
                "energy": 0.20,
                "phrase": 0.20,
                "vocal": 0.10,
                "variety": 0.05,
            }
        return {
            "bpm": self.bpm / total,
            "harmonic": self.harmonic / total,
            "energy": self.energy / total,
            "phrase": self.phrase / total,
            "vocal": self.vocal / total,
            "variety": self.variety / total,
        }


@dataclass
class SmartShuffleSettings:
    """Operational settings for candidate selection and sequencing."""

    max_bpm_diff: float = 15.0
    max_tempo_adjustment_pct: float = 8.0
    harmonic_preference: Literal["strict", "flexible", "any"] = "flexible"
    energy_preference: Literal["smooth", "balanced", "energetic"] = "balanced"
    recent_exclusion_count: int = 5
    transition_duration: float = 8.0
    diversity_level: Literal["similarity", "balanced", "variety"] = "balanced"
    weights: ShuffleWeights = field(default_factory=ShuffleWeights)


# Central default configuration instance
DEFAULT_SHUFFLE_CONFIG = SmartShuffleSettings()

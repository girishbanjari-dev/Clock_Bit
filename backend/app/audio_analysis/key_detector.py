"""AutoMix AI — Musical Key & Harmonic Compatibility Detection Engine.

Implements the Krumhansl-Schmuckler Key-Finding Algorithm using 12-dimensional
chroma features. Computes Pearson correlation against perceptual pitch-class
profiles and assigns DJ-standard Camelot Wheel notation.
"""

from typing import Any
import numpy as np
import librosa

PITCH_CLASSES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]

# Krumhansl-Kessler key profiles
MAJOR_PROFILE = np.array([6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88])
MINOR_PROFILE = np.array([6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17])

# Camelot Wheel Mappings for harmonic mixing
CAMELOT_MAP = {
    # Major (B)
    "C Major": "8B",
    "G Major": "9B",
    "D Major": "10B",
    "A Major": "11B",
    "E Major": "12B",
    "B Major": "1B",
    "F# Major": "2B",
    "C# Major": "3B",
    "G# Major": "4B",
    "D# Major": "5B",
    "A# Major": "6B",
    "F Major": "7B",
    # Minor (A)
    "A Minor": "8A",
    "E Minor": "9A",
    "B Minor": "10A",
    "F# Minor": "11A",
    "C# Minor": "12A",
    "G# Minor": "1A",
    "D# Minor": "2A",
    "A# Minor": "3A",
    "F Minor": "4A",
    "C Minor": "5A",
    "G Minor": "6A",
    "D Minor": "7A",
}


def detect_key(y: np.ndarray, sr: int) -> dict[str, Any]:
    """Estimate the musical key and confidence score of an audio recording.

    Args:
        y: Audio time series.
        sr: Sample rate.

    Returns:
        Dict containing:
            - musical_key: e.g. "C Major", "A Minor"
            - camelot_key: e.g. "8B", "8A"
            - display_key: e.g. "8B / C Maj"
            - confidence: float between 0.0 and 1.0
    """
    # Compute 12-dimensional chroma feature vectors
    chroma = librosa.feature.chroma_cqt(y=y, sr=sr)
    chroma_mean = np.mean(chroma, axis=1)

    # Normalize chroma
    chroma_norm = chroma_mean / (np.linalg.norm(chroma_mean) + 1e-6)

    best_corr = -1.0
    best_key = "C Major"

    # Evaluate against 12 Major and 12 Minor keys
    for i, root in enumerate(PITCH_CLASSES):
        # Rotate chroma so root is at index 0
        rotated = np.roll(chroma_norm, -i)

        # Pearson correlation with major profile
        r_maj = float(np.corrcoef(rotated, MAJOR_PROFILE)[0, 1])
        if r_maj > best_corr:
            best_corr = r_maj
            best_key = f"{root} Major"

        # Pearson correlation with minor profile
        r_min = float(np.corrcoef(rotated, MINOR_PROFILE)[0, 1])
        if r_min > best_corr:
            best_corr = r_min
            best_key = f"{root} Minor"

    confidence = round(max(0.0, min(1.0, best_corr)), 2)
    camelot = CAMELOT_MAP.get(best_key, "8B")

    # Short abbreviation for display (e.g. "C Maj", "A Min")
    short_name = best_key.replace("Major", "Maj").replace("Minor", "Min")
    display_key = f"{camelot} ({short_name})"

    return {
        "musical_key": best_key,
        "camelot_key": camelot,
        "display_key": display_key,
        "confidence": confidence,
    }

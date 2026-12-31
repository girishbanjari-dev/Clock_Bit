"""AutoMix AI — Energy & Dynamic Profile Analyzer.

Analyzes perceived energy, loudness, spectral brightness (spectral centroid),
and dynamic contrast to calculate an overall normalized energy score (0–100).
"""

from typing import Any
import numpy as np
import librosa


# Released music only fills this part of the raw scale, from quiet ballads to dance
# tracks, so it is stretched to make songs comparable
RAW_CALMEST = 49.0
RAW_LIVELIEST = 90.5


def analyze_energy(
    y: np.ndarray,
    sr: int,
    onset_envelope: np.ndarray | None = None,
) -> dict[str, Any]:
    """Calculate the energetic and dynamic profile of a song.

    Args:
        y: Audio time series.
        sr: Sample rate.
        onset_envelope: Precomputed onset strength envelope (optional).

    Returns:
        Dict containing:
            - energy: composite score between 0.0 and 100.0
            - mean_rms: average Root Mean Square loudness
            - peak_rms: maximum RMS loudness
            - dynamic_range_db: dynamic range in decibels
            - spectral_centroid_hz: average spectral brightness in Hz
    """
    # 1. RMS Energy
    rms_frames = librosa.feature.rms(y=y)[0]
    mean_rms = float(np.mean(rms_frames))
    peak_rms = float(np.max(rms_frames)) if len(rms_frames) > 0 else 0.0

    # 2. Dynamic Range in dB
    eps = 1e-6
    dynamic_range_db = float(20 * np.log10((peak_rms + eps) / (mean_rms + eps)))

    # 3. Spectral Centroid (perceived brightness)
    centroid_frames = librosa.feature.spectral_centroid(y=y, sr=sr)[0]
    mean_centroid = float(np.mean(centroid_frames))

    # 4. Onset Rhythm Strength
    if onset_envelope is None:
        onset_envelope = librosa.onset.onset_strength(y=y, sr=sr)
    mean_onset = float(np.mean(onset_envelope))

    # 5. Composite Normalized Energy Score (0 - 100)
    # RMS typically ranges 0.02 - 0.25 (scaled 0-40)
    rms_score = min(40.0, (mean_rms / 0.20) * 40.0)

    # Spectral centroid typically ranges 1000 - 4000 Hz (scaled 0-35)
    centroid_score = min(35.0, (mean_centroid / 3500.0) * 35.0)

    # Onset rhythmic drive (scaled 0-25)
    onset_score = min(25.0, (mean_onset / 2.5) * 25.0)

    raw_energy = rms_score + centroid_score + onset_score
    composite_energy = max(0.0, min(100.0, 100.0 * (raw_energy - RAW_CALMEST) / (RAW_LIVELIEST - RAW_CALMEST)))

    return {
        "energy": round(composite_energy, 1),
        "mean_rms": round(mean_rms, 4),
        "peak_rms": round(peak_rms, 4),
        "dynamic_range_db": round(dynamic_range_db, 1),
        "spectral_centroid_hz": round(mean_centroid, 1),
    }

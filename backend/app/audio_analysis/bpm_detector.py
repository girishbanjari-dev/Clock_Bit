"""AutoMix AI — BPM & Tempo Detection Engine.

Detects track tempo using onset strength envelopes and dynamic beat tracking.
Handles octave corrections to normalize BPMs within standard DJ ranges (70–180 BPM).
"""

import numpy as np
import librosa


def detect_bpm(
    y: np.ndarray,
    sr: int,
    onset_envelope: np.ndarray | None = None,
    min_bpm: float = 60.0,
    max_bpm: float = 200.0,
) -> float:
    """Detect the tempo (BPM) of an audio signal.

    Args:
        y: Audio time series.
        sr: Sample rate.
        onset_envelope: Precomputed onset strength envelope (optional).
        min_bpm: Minimum expected tempo.
        max_bpm: Maximum expected tempo.

    Returns:
        Estimated BPM as a float rounded to 1 decimal place.
    """
    if onset_envelope is None:
        onset_envelope = librosa.onset.onset_strength(y=y, sr=sr)

    # Use standard beat tracking on onset envelope
    tempo_res, _ = librosa.beat.beat_track(onset_envelope=onset_envelope, sr=sr)

    # Extract scalar float value
    if hasattr(tempo_res, "__len__"):
        bpm = float(tempo_res[0]) if len(tempo_res) > 0 else 120.0
    elif hasattr(tempo_res, "item"):
        bpm = float(tempo_res.item())
    else:
        bpm = float(tempo_res)

    if bpm <= 0:
        return 120.0  # Fallback default

    # Octave error correction (halving or doubling)
    while bpm < min_bpm and bpm > 0:
        bpm *= 2.0
    while bpm > max_bpm:
        bpm /= 2.0

    return round(bpm, 1)

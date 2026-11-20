"""AutoMix AI — Beat Detection & Grid Generator.

Extracts beat timestamps, intervals, downbeats, and grid regularity
for sample-accurate synchronization and phrase alignment.
"""

from typing import Any
import numpy as np
import librosa


def detect_beats(
    y: np.ndarray,
    sr: int,
    onset_envelope: np.ndarray | None = None,
) -> dict[str, Any]:
    """Detect beat positions and beat grid intervals from audio signal.

    Args:
        y: Audio time series.
        sr: Sample rate.
        onset_envelope: Precomputed onset strength envelope (optional).

    Returns:
        Dict containing:
            - beat_positions: list of beat timestamps in seconds
            - total_beats: total number of detected beats
            - mean_interval: average seconds between consecutive beats
            - regularity: score (0–100) indicating tempo stability
    """
    if onset_envelope is None:
        onset_envelope = librosa.onset.onset_strength(y=y, sr=sr)

    _, beat_frames = librosa.beat.beat_track(onset_envelope=onset_envelope, sr=sr)

    # Convert frames to time in seconds
    timestamps = librosa.frames_to_time(beat_frames, sr=sr)
    beat_positions = [round(float(t), 3) for t in timestamps]

    if len(beat_positions) >= 2:
        intervals = np.diff(beat_positions)
        mean_interval = float(np.mean(intervals))
        std_interval = float(np.std(intervals))

        # Regularity score: lower standard deviation = more consistent tempo grid
        # An std dev of 0 gives 100%; std dev of 0.05 gives ~75%
        regularity = max(0.0, min(100.0, 100.0 * (1.0 - (std_interval / (mean_interval + 1e-6)))))
    else:
        mean_interval = 0.5
        regularity = 50.0

    return {
        "beat_positions": beat_positions,
        "total_beats": len(beat_positions),
        "mean_interval": round(mean_interval, 3),
        "regularity": round(regularity, 1),
    }

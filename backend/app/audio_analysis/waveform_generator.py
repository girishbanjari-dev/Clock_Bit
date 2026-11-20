"""AutoMix AI — Waveform Peak Data Generator.

Generates downsampled, normalized peak arrays for rendering smooth,
responsive visual waveforms in the frontend without high memory overhead.
"""

import numpy as np


def generate_waveform_peaks(y: np.ndarray, num_peaks: int = 200) -> list[float]:
    """Generate downsampled, normalized peak amplitudes from an audio array.

    Args:
        y: Audio time series.
        num_peaks: Desired number of waveform peak points (default: 200).

    Returns:
        List of normalized float values between 0.0 and 1.0.
    """
    if len(y) == 0:
        return [0.0] * num_peaks

    # Absolute amplitudes
    abs_y = np.abs(y)

    chunk_size = len(abs_y) // num_peaks
    if chunk_size == 0:
        # Array shorter than num_peaks: pad with zeroes
        max_val = float(np.max(abs_y)) if len(abs_y) > 0 else 1.0
        normalized = (abs_y / (max_val + 1e-6)).tolist()
        return [round(float(v), 3) for v in normalized] + [0.0] * (num_peaks - len(normalized))

    peaks = []
    for i in range(num_peaks):
        start = i * chunk_size
        end = start + chunk_size if i < num_peaks - 1 else len(abs_y)
        chunk = abs_y[start:end]
        peak = float(np.max(chunk)) if len(chunk) > 0 else 0.0
        peaks.append(peak)

    # Normalize across entire waveform
    max_peak = max(peaks) if peaks else 1.0
    if max_peak > 0:
        normalized_peaks = [round(float(p / max_peak), 3) for p in peaks]
    else:
        normalized_peaks = [0.0] * num_peaks

    return normalized_peaks

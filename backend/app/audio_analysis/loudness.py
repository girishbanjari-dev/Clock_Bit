"""AutoMix AI — Loudness: how loud a song sounds, and how to even it out.

Integrated loudness after ITU-R BS.1770, the measure streaming services use. The
file is read in blocks at its own sample rate, so this needs very little memory.
"""

from pathlib import Path
from typing import Any

import numpy as np
import soundfile as sf
from scipy.signal import sosfilt

BLOCK_SECONDS = 0.1
GATE_LUFS = -70.0
RELATIVE_GATE_LU = -10.0
OFFSET = -0.691

# Peaks stay below this when a quiet song is turned up
PEAK_CEILING_DB = -1.0
MAX_CUT_DB = 12.0
MAX_BOOST_DB = 6.0


def _k_weighting(rate: int) -> np.ndarray:
    """The BS.1770 filter pair: head shelf, then low cut."""
    k = np.tan(np.pi * 1681.974450955533 / rate)
    q = 0.7071752369554196
    high = 10 ** (3.999843853973347 / 20)
    band = high**0.4996667741545416
    a0 = 1 + k / q + k * k
    shelf = [
        (high + band * k / q + k * k) / a0,
        2 * (k * k - high) / a0,
        (high - band * k / q + k * k) / a0,
        1.0,
        2 * (k * k - 1) / a0,
        (1 - k / q + k * k) / a0,
    ]
    k = np.tan(np.pi * 38.13547087602444 / rate)
    q = 0.5003270373238773
    a0 = 1 + k / q + k * k
    low_cut = [1.0, -2.0, 1.0, 1.0, 2 * (k * k - 1) / a0, (1 - k / q + k * k) / a0]
    return np.array([shelf, low_cut])


def measure_loudness(file_path: Path) -> dict[str, float | None]:
    """Measure a file's integrated loudness (LUFS) and sample peak (dBFS)."""
    with sf.SoundFile(str(file_path)) as audio:
        sections = _k_weighting(audio.samplerate)
        state = np.zeros((sections.shape[0], 2, audio.channels))
        step = int(audio.samplerate * BLOCK_SECONDS)
        powers: list[np.ndarray] = []
        peak = 0.0
        for block in audio.blocks(blocksize=step * 100, dtype="float32", always_2d=True):
            peak = max(peak, float(np.abs(block).max(initial=0.0)))
            weighted, state = sosfilt(sections, block, axis=0, zi=state)
            whole = len(weighted) // step
            if whole:
                squares = weighted[: whole * step].reshape(whole, step, -1) ** 2
                powers.append(squares.mean(axis=1).sum(axis=1))

    peak_db = round(20 * float(np.log10(peak)), 2) if peak > 0 else None
    steps = np.concatenate(powers) if powers else np.zeros(0)
    if len(steps) < 4:
        return {"lufs": None, "peak_db": peak_db}

    # 400 ms windows that overlap by three quarters
    windows = np.convolve(steps, np.ones(4) / 4, "valid")
    levels = OFFSET + 10 * np.log10(windows + 1e-12)
    audible = windows[levels > GATE_LUFS]
    if not len(audible):
        return {"lufs": None, "peak_db": peak_db}
    gate = OFFSET + 10 * np.log10(audible.mean()) + RELATIVE_GATE_LU
    counted = windows[levels > max(gate, GATE_LUFS)]
    return {"lufs": round(float(OFFSET + 10 * np.log10(counted.mean())), 2), "peak_db": peak_db}


def trim_for(loudness: dict[str, Any], target_lufs: float) -> float:
    """Gain in dB that brings a song to the target, without making it clip."""
    if loudness.get("lufs") is None:
        return 0.0
    gain = target_lufs - loudness["lufs"]
    if gain > 0:
        headroom = PEAK_CEILING_DB - (loudness.get("peak_db") or 0.0)
        gain = min(gain, max(0.0, headroom), MAX_BOOST_DB)
    return round(max(gain, -MAX_CUT_DB), 2)

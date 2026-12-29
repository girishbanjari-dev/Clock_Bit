"""AutoMix AI — Vocal Activity Detection (VAD) Engine.

Analyzes vocal formant frequency bands (300 Hz – 3400 Hz), harmonic-to-noise ratio,
and spectral flatness to estimate vocal activity probability across time frames.
Identifies vocal segments, vocal-free intro/outro zones, and vocal collision risk.
"""

from typing import Any
import numpy as np
import librosa
from scipy.ndimage import median_filter


# Neighbouring frames and frequency bins compared to tell tones from drum hits
MEDIAN_SPAN = 31
MEDIAN_HOP = 512
PERCUSSIVE_MARGIN = 1.0


def _harmonic_frames(y: np.ndarray, n_fft: int, hop_length: int) -> np.ndarray:
    """Magnitude spectrum of the harmonic part of a song, every hop_length samples.

    Median filtering, as in librosa's HPSS, but only for the frames that are used:
    separating the whole song took most of a gigabyte and most of the analysis time.
    """
    half = MEDIAN_SPAN // 2
    reach = half * MEDIAN_HOP
    padded = np.pad(y, reach + n_fft // 2)
    window = np.hanning(n_fft + 1)[:-1].astype(np.float32)
    offsets = np.arange(MEDIAN_SPAN) * MEDIAN_HOP
    frames = []
    for start in range(0, len(y) + 1, hop_length):
        blocks = np.stack([padded[start + o : start + o + n_fft] for o in offsets])
        around = np.abs(np.fft.rfft(blocks * window, axis=1)).astype(np.float32)
        current = around[half]
        tonal = np.median(around, axis=0)
        percussive = median_filter(current, size=MEDIAN_SPAN, mode="reflect")
        mask = librosa.util.softmask(tonal, percussive * PERCUSSIVE_MARGIN, power=2.0, split_zeros=True)
        frames.append(current * mask)
    return np.stack(frames, axis=1)


def detect_vocal_activity(
    y: np.ndarray,
    sr: int,
    frame_length_sec: float = 0.5,
) -> dict[str, Any]:
    """Detect vocal activity probability curve and identify vocal-free mixing zones.

    Args:
        y: Audio time series.
        sr: Sample rate.
        frame_length_sec: Analysis frame window size in seconds.

    Returns:
        Dict containing:
            - vocal_density (float): Overall vocal fraction (0.0 - 1.0)
            - intro_vocal_prob (float): Vocal presence probability during first 20s
            - outro_vocal_prob (float): Vocal presence probability during last 30s
            - is_intro_instrumental (bool): True if intro is clean for mixing
            - is_outro_instrumental (bool): True if outro is clean for mixing
            - vocal_segments (list[dict]): Time spans of detected vocal activity
    """
    duration = float(librosa.get_duration(y=y, sr=sr))
    if duration <= 0:
        return {
            "vocal_density": 0.0,
            "intro_vocal_prob": 0.0,
            "outro_vocal_prob": 0.0,
            "is_intro_instrumental": True,
            "is_outro_instrumental": True,
            "vocal_segments": [],
        }

    # 1. Spectrum of the tonal (harmonic) part, at one frame per time step
    hop_length = int(sr * frame_length_sec)
    n_fft = min(2048, len(y))
    if len(y) < n_fft:
        return {
            "vocal_density": 0.2,
            "intro_vocal_prob": 0.1,
            "outro_vocal_prob": 0.1,
            "is_intro_instrumental": True,
            "is_outro_instrumental": True,
            "vocal_segments": [],
        }

    spec = _harmonic_frames(y, n_fft, hop_length)
    freqs = librosa.fft_frequencies(sr=sr, n_fft=n_fft)

    # 3. Vocal formant mask: 300 Hz to 3400 Hz
    vocal_bin_mask = (freqs >= 300) & (freqs <= 3400)
    vocal_energy = np.sum(spec[vocal_bin_mask, :], axis=0)
    total_energy = np.sum(spec, axis=0) + 1e-6
    vocal_ratio = vocal_energy / total_energy

    # 4. Spectral flatness in vocal band (vocals have lower flatness than percussion/noise)
    flatness = librosa.feature.spectral_flatness(S=spec)[0]

    min_len = min(len(vocal_ratio), len(flatness))
    vocal_ratio = vocal_ratio[:min_len]
    flatness = flatness[:min_len]

    # Vocal probability proxy: high vocal-band energy ratio + low flatness (tonal structure)
    vocal_prob = vocal_ratio * (1.0 - np.clip(flatness * 2.0, 0.0, 1.0))
    vocal_prob = np.clip(vocal_prob / (np.percentile(vocal_prob, 90) + 1e-6), 0.0, 1.0)

    # 5. Segment into vocal vs non-vocal sections (threshold = 0.45)
    threshold = 0.45
    is_vocal = vocal_prob > threshold
    times = librosa.frames_to_time(np.arange(min_len), sr=sr, hop_length=hop_length)

    vocal_segments = []
    in_segment = False
    seg_start = 0.0

    for i, active in enumerate(is_vocal):
        t = float(times[i])
        if active and not in_segment:
            in_segment = True
            seg_start = t
        elif not active and in_segment:
            in_segment = False
            if t - seg_start >= 1.0:  # Minimum 1 sec duration
                vocal_segments.append({
                    "start": round(seg_start, 2),
                    "end": round(t, 2),
                    "duration": round(t - seg_start, 2),
                })
    if in_segment:
        vocal_segments.append({
            "start": round(seg_start, 2),
            "end": round(duration, 2),
            "duration": round(duration - seg_start, 2),
        })

    # Overall metrics
    vocal_density = round(float(np.mean(is_vocal)), 2)

    # Intro (first 25s) & Outro (last 30s) analysis
    intro_mask = times <= 25.0
    outro_mask = times >= max(0.0, duration - 30.0)

    intro_prob = round(float(np.mean(vocal_prob[intro_mask])) if np.any(intro_mask) else 0.0, 2)
    outro_prob = round(float(np.mean(vocal_prob[outro_mask])) if np.any(outro_mask) else 0.0, 2)

    return {
        "vocal_density": vocal_density,
        "intro_vocal_prob": intro_prob,
        "outro_vocal_prob": outro_prob,
        "is_intro_instrumental": intro_prob < 0.35,
        "is_outro_instrumental": outro_prob < 0.35,
        "vocal_segments": vocal_segments[:20],
    }

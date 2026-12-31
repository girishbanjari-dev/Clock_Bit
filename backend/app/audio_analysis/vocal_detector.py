"""AutoMix AI — Vocal Activity Detection.

A small trained model decides, four times a second, whether someone is singing. It
is a logistic regression over timbre, stereo width and tonality, each compared with
the rest of the same song. ``scripts/train_vocal_model.py`` trains it from songs
with synced lyrics and reports how well it does on songs it has not seen.
"""

import json
from functools import lru_cache
from pathlib import Path
from typing import Any

import librosa
import numpy as np
from scipy.ndimage import uniform_filter1d

MODEL_FILE = Path(__file__).parent / "models" / "vocal_model.json"

SAMPLE_RATE = 22050
STEP_SECONDS = 0.25
N_FFT = 2048
HOP = 512
N_MELS = 64
N_MFCC = 20
STEREO_BANDS = 16
TONALITY_BANDS = 8
# Steps averaged around each moment, for what the music is doing at large
CONTEXT_STEPS = (5, 13)
# Moments this far below the loudest one say nothing about the song's usual sound
QUIET_DB = 45.0
# With less difference than this between the channels, a file is mono in all but name
MONO_BELOW = 1e-6

SMOOTHING_STEPS = 7
VOCAL_THRESHOLD = 0.5
SHORTEST_VOCAL = 1.0
SHORTEST_PAUSE = 0.75
INTRO_SECONDS = 25.0
OUTRO_SECONDS = 30.0
INSTRUMENTAL_BELOW = 0.35


def stereo_columns() -> np.ndarray:
    """Which features describe stereo width; they are empty for mono files."""
    per_moment = 2 * (N_MFCC + STEREO_BANDS + TONALITY_BANDS) + N_MFCC + 1
    base = np.zeros(per_moment, dtype=bool)
    for start in (N_MFCC, N_MFCC + STEREO_BANDS + TONALITY_BANDS + N_MFCC):
        base[start : start + STEREO_BANDS] = True
    return np.tile(base, 1 + len(CONTEXT_STEPS))


def vocal_features(y: np.ndarray, sr: int) -> np.ndarray:
    """Describe the sound every STEP_SECONDS, relative to the rest of the song.

    Args:
        y: Mono samples, or stereo as (2, samples). Lead vocals are usually mixed to
            the centre, which only stereo shows.
        sr: Sample rate.
    """
    if sr != SAMPLE_RATE:
        y = librosa.resample(y, orig_sr=sr, target_sr=SAMPLE_RATE)
    left, right = (y[0], y[1]) if y.ndim == 2 else (y, y)
    bank = librosa.filters.mel(sr=SAMPLE_RATE, n_fft=N_FFT, n_mels=N_MELS, fmin=80, fmax=8000)

    def mel_power(signal: np.ndarray) -> np.ndarray:
        return bank @ (np.abs(librosa.stft(signal, n_fft=N_FFT, hop_length=HOP)) ** 2)

    mid, side = mel_power((left + right) / 2), mel_power((left - right) / 2)
    top = float(mid.max()) + 1e-12
    frames = mid.shape[1]

    timbre = librosa.feature.mfcc(S=librosa.power_to_db(mid), n_mfcc=N_MFCC)
    if side.max() > MONO_BELOW * top:
        width = np.log((mid + 1e-8 * top) / (side + 1e-8 * top)).reshape(STEREO_BANDS, -1, frames).mean(axis=1)
    else:
        width = np.zeros((STEREO_BANDS, frames))
    bands = mid.reshape(TONALITY_BANDS, -1, frames)
    tonality = np.exp(np.log(bands + 1e-6 * top).mean(axis=1)) / (bands.mean(axis=1) + 1e-9)
    sound = np.vstack([timbre, width, tonality])
    movement = np.abs(np.diff(timbre, axis=1, prepend=timbre[:, :1]))
    level = librosa.power_to_db(mid.sum(axis=0))[None]

    steps = max(1, int(y.shape[-1] / SAMPLE_RATE / STEP_SECONDS))
    centres = ((np.arange(steps) + 0.5) * STEP_SECONDS * SAMPLE_RATE / HOP).astype(int)
    reach = int(0.25 * SAMPLE_RATE / HOP)
    first = np.clip(centres - reach, 0, frames - 1)
    last = np.clip(centres + reach, 1, frames)

    def averaged(values: np.ndarray) -> np.ndarray:
        total = np.cumsum(np.pad(values.astype(np.float64), ((0, 0), (1, 0))), axis=1)
        return (total[:, last] - total[:, first]) / (last - first)

    mean = averaged(sound)
    spread = np.sqrt(np.maximum(0.0, averaged(sound**2) - mean**2))
    moments = np.vstack([mean, spread, averaged(movement), averaged(level)]).T

    playing = moments[:, -1] > moments[:, -1].max() - QUIET_DB
    usual = np.median(moments[playing], axis=0)
    # A feature that never changes, like width in a mono file, carries no information
    scale = moments[playing].std(axis=0)
    relative = np.where(scale > 1e-4, (moments - usual) / np.maximum(scale, 1e-4), 0.0)
    context = [uniform_filter1d(relative, size, axis=0, mode="nearest") for size in CONTEXT_STEPS]
    return np.hstack([relative, *context]).astype(np.float32)


@lru_cache(maxsize=1)
def _model() -> dict[str, Any]:
    raw = json.loads(MODEL_FILE.read_text(encoding="utf-8"))
    return {"weights": np.array(raw["weights"]), "bias": raw["bias"]}


def smooth_probability(probability: np.ndarray) -> np.ndarray:
    """Even out flicker between neighbouring moments."""
    return uniform_filter1d(probability, SMOOTHING_STEPS, mode="nearest")


def vocal_probability(y: np.ndarray, sr: int) -> np.ndarray:
    """Probability that someone is singing, every STEP_SECONDS."""
    model = _model()
    score = vocal_features(y, sr) @ model["weights"] + model["bias"]
    return smooth_probability(1.0 / (1.0 + np.exp(-np.clip(score, -30, 30))))


def spans_from_probability(probability: np.ndarray, duration: float) -> list[tuple[float, float]]:
    """Turn the probability curve into the spans that are sung."""
    singing = np.concatenate([[False], probability > VOCAL_THRESHOLD, [False]])
    edges = np.flatnonzero(np.diff(singing.astype(int))) * STEP_SECONDS
    spans: list[tuple[float, float]] = []
    for start, end in zip(edges[::2], edges[1::2]):
        if spans and start - spans[-1][1] < SHORTEST_PAUSE:
            spans[-1] = (spans[-1][0], float(end))
        else:
            spans.append((float(start), float(end)))
    return [(a, min(b, duration)) for a, b in spans if b - a >= SHORTEST_VOCAL]


def detect_vocal_activity(y: np.ndarray, sr: int) -> dict[str, Any]:
    """Find where a song is sung.

    Args:
        y: Mono samples, or stereo as (2, samples).
        sr: Sample rate.

    Returns:
        Dict containing:
            - vocal_density (float): Share of the song that is sung
            - intro_vocal_prob, outro_vocal_prob (float): Average vocal probability
              over the first 25 and last 30 seconds
            - is_intro_instrumental, is_outro_instrumental (bool)
            - vocal_segments (list[dict]): Spans that are sung
    """
    duration = y.shape[-1] / sr
    if duration < 1.0 or not np.any(y):
        probability = np.zeros(max(1, int(duration / STEP_SECONDS)))
    else:
        probability = vocal_probability(y, sr)

    spans = spans_from_probability(probability, duration)
    intro = round(float(probability[: int(INTRO_SECONDS / STEP_SECONDS)].mean()), 2)
    outro = round(float(probability[-int(OUTRO_SECONDS / STEP_SECONDS) :].mean()), 2)
    return {
        "vocal_density": round(sum(b - a for a, b in spans) / max(duration, 1e-6), 2),
        "intro_vocal_prob": intro,
        "outro_vocal_prob": outro,
        "is_intro_instrumental": intro < INSTRUMENTAL_BELOW,
        "is_outro_instrumental": outro < INSTRUMENTAL_BELOW,
        "vocal_segments": [
            {"start": round(a, 2), "end": round(b, 2), "duration": round(b - a, 2)} for a, b in spans
        ],
    }

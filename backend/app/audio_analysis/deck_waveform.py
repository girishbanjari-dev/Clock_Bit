"""AutoMix AI — Detailed waveforms for the DJ decks.

Fifty points a second, split into bass, middle and treble, so beats can be seen
and lined up by eye. Stored as bytes: a five-minute song takes about 60 KB.
"""

import base64
import json
import logging
from pathlib import Path
from typing import Any

import librosa
import numpy as np
from scipy.signal import butter, sosfilt

from app.audio_analysis.gate import heavy_audio_work
from app.config import settings

logger = logging.getLogger(__name__)

WAVEFORM_VERSION = 1
POINTS_PER_SECOND = 50
SAMPLE_RATE = 22050
LOW_BELOW_HZ = 200.0
HIGH_ABOVE_HZ = 2500.0
# Loudest points, as a share of all, that may be cut off at the top
CLIPPED_SHARE = 0.002


def build_deck_waveform(y: np.ndarray, sr: int) -> dict[str, Any]:
    """Measure the peak level of each band, POINTS_PER_SECOND times a second.

    Returns:
        Dict with the points per second and, for "low", "mid" and "high", one byte
        per point as base64. Each band fills its own range, like the bands of an EQ.
    """
    edges = np.arange(0, len(y), sr / POINTS_PER_SECOND).astype(int)
    filters = {
        "low": butter(2, LOW_BELOW_HZ, "lowpass", fs=sr, output="sos"),
        "mid": butter(2, [LOW_BELOW_HZ, HIGH_ABOVE_HZ], "bandpass", fs=sr, output="sos"),
        "high": butter(2, HIGH_ABOVE_HZ, "highpass", fs=sr, output="sos"),
    }
    bands = {}
    for name, sections in filters.items():
        peaks = np.maximum.reduceat(np.abs(sosfilt(sections, y)), edges) if len(edges) else np.zeros(0)
        top = float(np.quantile(peaks, 1 - CLIPPED_SHARE)) if len(peaks) else 0.0
        levels = np.clip(peaks / top, 0.0, 1.0) if top > 1e-6 else np.zeros(len(peaks))
        bands[name] = base64.b64encode((levels * 255).astype(np.uint8).tobytes()).decode("ascii")
    return {"version": WAVEFORM_VERSION, "points_per_second": POINTS_PER_SECOND, **bands}


def _waveform_file(track_id: int) -> Path:
    return settings.waveform_path_resolved / f"{track_id}.deck.json"


def save_deck_waveform(track_id: int, file_path: Path, waveform: dict[str, Any], source: str | None = None) -> None:
    """Cache a deck waveform next to the track's other waveform."""
    target = _waveform_file(track_id)
    target.parent.mkdir(parents=True, exist_ok=True)
    partial = target.with_suffix(".tmp")
    partial.write_text(json.dumps({**waveform, "source": source or file_path.name}), encoding="utf-8")
    partial.replace(target)


def get_deck_waveform(track_id: int, file_path: Path, source: str | None = None) -> dict[str, Any] | None:
    """Return a track's deck waveform, measuring the file if there is none yet.

    Args:
        track_id: ID of the track.
        file_path: Its audio file.
        source: Names the contents of the file, by default the file's own name.
    """
    try:
        cached = json.loads(_waveform_file(track_id).read_text(encoding="utf-8"))
        if cached.get("version") == WAVEFORM_VERSION and cached.get("source") == (source or file_path.name):
            return cached
    except (OSError, ValueError):
        pass
    if not file_path.is_file():
        return None
    with heavy_audio_work:
        y, sr = librosa.load(str(file_path), sr=SAMPLE_RATE, mono=True)
        waveform = build_deck_waveform(y, int(sr))
    save_deck_waveform(track_id, file_path, waveform, source)
    return waveform

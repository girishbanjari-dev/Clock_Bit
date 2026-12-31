"""AutoMix AI — Mix Profile: where and how a song can be blended.

A beat-matched blend needs a beat grid accurate to a few milliseconds, which a
general beat tracker does not give. Most recorded music keeps a constant tempo,
so this module fits one precise tempo to the whole song and then finds where the
beats and bars fall near its start and its end.
"""

import json
import logging
from concurrent.futures import Executor, Future, ThreadPoolExecutor
from pathlib import Path
from typing import Any

import librosa
import numpy as np

from app.audio_analysis.deck_waveform import build_deck_waveform, save_deck_waveform
from app.audio_analysis.energy_analyzer import analyze_energy
from app.audio_analysis.loudness import measure_loudness
from app.audio_analysis.phrase_classifier import classify_structure
from app.audio_analysis.vocal_detector import detect_vocal_activity
from app.config import settings

logger = logging.getLogger(__name__)

# Steps of one song's analysis that run side by side. They share the decoded song, so
# this takes far less memory than several songs at once; more than three gain nothing
STEPS_AT_ONCE = 3

# Bump when the analysis changes, so cached profiles are rebuilt
PROFILE_VERSION = 3

SAMPLE_RATE = 22050
HOP = 128
FPS = SAMPLE_RATE / HOP

REGION_SECONDS = 45.0
# How far beats must stand out from the rest of the signal to be trusted
MIN_BEAT_CLARITY = 3.0
# Faster songs are counted in half time, as listeners feel them
FASTEST_BPM = 160.0
SILENCE_DB = -45.0
# Below this, relative to the song's usual level, the ending has faded away
FADED_DB = -14.0
# Above this, it is still going at full strength
STRONG_DB = -6.0
OPENING_SECONDS = 4.0


def _onset_envelopes(y: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Return the full-band and bass onset strength, at HOP resolution."""
    mel = librosa.feature.melspectrogram(
        y=y, sr=SAMPLE_RATE, n_fft=1024, hop_length=HOP, n_mels=40, fmax=8000
    )
    loudness = np.log1p(100.0 * mel / (mel.max() + 1e-9))
    rise = np.maximum(0.0, np.diff(loudness, axis=1, prepend=loudness[:, :1]))
    full = rise.mean(axis=0)
    window = int(FPS * 0.5)
    full = np.maximum(0.0, full - np.convolve(full, np.ones(window) / window, "same"))
    return full, rise[:3].mean(axis=0)


def _find_tempo(envelope: np.ndarray, near: float | None = None) -> float:
    """Tempo whose beat and its subdivisions carry the most rhythmic energy."""
    size = 1 << 18
    spectrum = np.abs(np.fft.rfft(envelope * np.hanning(len(envelope)), size))
    freqs = np.fft.rfftfreq(size, 1.0 / FPS)
    bpms = np.arange(65.0, 190.0, 0.02) if near is None else np.arange(near * 0.97, near * 1.03, 0.02)

    def strength(multiple: float) -> np.ndarray:
        return np.interp(bpms / 60.0 * multiple, freqs, spectrum)

    score = strength(1) + 0.8 * strength(2) + 0.4 * strength(4) + 0.3 * strength(0.5)
    if near is None:
        # Ambiguous tempos resolve towards the range most music sits in
        score = score * np.exp(-0.5 * (np.log2(bpms / 115.0) / 0.6) ** 2)
    return float(bpms[score.argmax()])


def _find_beat_phase(envelope: np.ndarray, offset: float, bpm: float) -> tuple[float, float]:
    """Return a beat time and how clearly the beats stand out around it."""
    period = 60.0 / bpm
    times = np.arange(len(envelope)) / FPS
    smooth = np.convolve(envelope, np.hanning(9) / np.hanning(9).sum(), "same")
    candidates = np.arange(0.0, period, 0.002)
    strengths = np.array(
        [np.interp(np.arange(c, times[-1], period), times, smooth).mean() for c in candidates]
    )
    best = int(strengths.argmax())
    return offset + float(candidates[best]), float(strengths[best] / (strengths.mean() + 1e-9))


def _score_downbeats(
    y: np.ndarray, bass: np.ndarray, beats: np.ndarray, period: float, per_bar: int
) -> np.ndarray:
    """Score each beat position in the bar: chords change and bass lands on the first.

    Element i is the evidence that beats[i], beats[i + per_bar], ... open the bars.
    """
    start = max(0.0, float(beats[0]) - 0.1)
    region = y[int(start * SAMPLE_RATE) : int((beats[-1] + period) * SAMPLE_RATE)]
    hop = 1024
    # Fixed tuning: estimating it is slow, and only relative change matters here
    chroma = librosa.feature.chroma_stft(y=region, sr=SAMPLE_RATE, n_fft=4096, hop_length=hop, tuning=0.0)

    vectors = np.zeros((len(beats), 12))
    for i, time in enumerate(beats):
        low = int((time - start) * SAMPLE_RATE / hop)
        high = max(low + 1, int((time - start + period) * SAMPLE_RATE / hop))
        if low < chroma.shape[1]:
            vector = chroma[:, low:high].mean(axis=1)
            vectors[i] = vector / (np.linalg.norm(vector) + 1e-9)
    # Compare the two beats either side, which ignores passing notes
    change = np.zeros(len(beats))
    for i in range(2, len(beats) - 1):
        before, after = vectors[i - 2] + vectors[i - 1], vectors[i] + vectors[i + 1]
        change[i] = 1.0 - float(np.dot(before, after)) / 4.0
    hits = np.array(
        [bass[max(0, int((t - 0.03) * FPS)) : int((t + 0.05) * FPS) + 1].max(initial=0.0) for t in beats]
    )

    def share(values: np.ndarray) -> np.ndarray:
        folded = np.array([values[i::per_bar].mean() for i in range(per_bar)])
        return folded / (folded.sum() + 1e-9)

    return share(change) + 0.5 * share(hits)


def build_mix_profile(y: np.ndarray, sr: int) -> dict[str, Any]:
    """Describe the tempo, bars, and audible extent of a song.

    Returns:
        Dict containing:
            - bpm (float): Precise tempo of the whole song
            - duration, audible_start, music_end (float): Seconds
            - strong_end (float): When the song last plays at full strength
            - opening_db (float): Level of its first bars, relative to its usual level
            - head, tail (dict): bpm, downbeat time, and whether the beat is
              steady enough to blend on, near the start and the end
    """
    if sr != SAMPLE_RATE:
        y = librosa.resample(y, orig_sr=sr, target_sr=SAMPLE_RATE)
    duration = len(y) / SAMPLE_RATE

    # Loudness over time, for where the music starts and fades
    rms_hop = 2048
    rms = librosa.feature.rms(y=y, frame_length=4096, hop_length=rms_hop)[0]
    level = 20.0 * np.log10(rms + 1e-9)
    usual = float(np.percentile(level, 70))
    rms_time = rms_hop / SAMPLE_RATE
    audible = np.flatnonzero(level > max(usual + SILENCE_DB, -70.0))
    audible_start = float(audible[0] * rms_time) if len(audible) else 0.0
    window = max(1, int(1.5 / rms_time))
    # Repeating the outer values keeps the average honest at both ends of the file
    edges = (window // 2, window - 1 - window // 2)
    steady_level = np.convolve(np.pad(level, edges, mode="edge"), np.ones(window) / window, "valid")
    present = np.flatnonzero(steady_level > usual + FADED_DB)
    music_end = min(duration, float((present[-1] + 1) * rms_time)) if len(present) else duration
    strong = np.flatnonzero(steady_level > usual + STRONG_DB)
    strong_end = min(music_end, float((strong[-1] + 1) * rms_time)) if len(strong) else music_end

    def opening_level(start: float) -> float:
        first = int(start / rms_time)
        return float(level[first : first + int(OPENING_SECONDS / rms_time)].mean() - usual)

    profile: dict[str, Any] = {
        "version": PROFILE_VERSION,
        "duration": round(duration, 3),
        "audible_start": round(audible_start, 3),
        "music_end": round(music_end, 3),
        "strong_end": round(strong_end, 3),
        "opening_db": round(opening_level(audible_start), 1),
    }
    unusable = {"bpm": 120.0, "downbeat": round(audible_start, 3), "clarity": 0.0, "steady": False}
    if duration < 20.0 or usual < -60.0:
        return {**profile, "bpm": None, "head": unusable, "tail": dict(unusable)}

    full, bass = _onset_envelopes(y)
    tempo = _find_tempo(full)

    spans = {
        "head": (audible_start, min(duration, audible_start + REGION_SECONDS)),
        "tail": (max(0.0, music_end - REGION_SECONDS), music_end),
    }
    pieces = {name: full[int(a * FPS) : int(b * FPS)] for name, (a, b) in spans.items()}
    beats = {n: _find_beat_phase(pieces[n], int(spans[n][0] * FPS) / FPS, tempo) for n in spans}

    # If both ends fit one grid, their distance pins the tempo down exactly
    period = 60.0 / tempo
    distance = beats["tail"][0] - beats["head"][0]
    count = round(distance / period)
    constant = False
    if count > 0 and min(c for _, c in beats.values()) >= MIN_BEAT_CLARITY:
        refined = 60.0 * count / distance
        constant = abs(refined / tempo - 1.0) < 0.0005
        tempo = refined if constant else tempo

    halved = tempo > FASTEST_BPM
    per_bar = 8 if halved else 4
    if constant:
        # One grid runs through the song, so all of it votes on where bars begin
        first = beats["head"][0]
        grid = np.arange(first, music_end, 60.0 / tempo)
        opening = int(_score_downbeats(y, bass, grid, 60.0 / tempo, per_bar).argmax())
        # The first bar line after the tail begins
        tail_beat = opening + per_bar * int(np.ceil((count - opening) / per_bar))
        downbeats = {"head": first + opening * 60.0 / tempo, "tail": first + tail_beat * 60.0 / tempo}

    for name, (start, end) in spans.items():
        local = tempo
        beat, clarity = beats[name]
        if constant:
            downbeat = downbeats[name]
        else:
            local = _find_tempo(pieces[name], near=tempo)
            beat, clarity = _find_beat_phase(pieces[name], int(start * FPS) / FPS, local)
            grid = np.arange(beat, end, 60.0 / local)
            downbeat = float(grid[int(_score_downbeats(y, bass, grid, 60.0 / local, per_bar).argmax())])
        profile[name] = {
            "bpm": round(local / 2 if halved else local, 3),
            "downbeat": round(downbeat, 3),
            "clarity": round(clarity, 2),
            "steady": clarity >= MIN_BEAT_CLARITY,
        }
    profile["bpm"] = round(tempo / 2 if halved else tempo, 1)
    profile["opening_db"] = round(opening_level(profile["head"]["downbeat"]), 1)
    return profile


def profile_song(
    y: np.ndarray, sr: int, steps: Executor, loudness: Future, onset_envelope: Future
) -> dict[str, Any]:
    """Build the full profile of a file whose audio is already decoded.

    Args:
        y: Its samples, mono or as (channels, samples).
        sr: Sample rate of ``y``.
        steps: Where the parts of the analysis run.
        loudness: The loudness of the file, which is measured at full quality.
        onset_envelope: The onset strength of the song. It has to be submitted to
            ``steps`` before this is called, as one of the steps waits for it.
    """
    mono = y.mean(axis=0) if y.ndim == 2 else y
    tempo = steps.submit(build_mix_profile, mono, sr)
    singing = steps.submit(detect_vocal_activity, y[:2] if y.ndim == 2 else y, sr)
    energy = steps.submit(lambda: analyze_energy(mono, sr, onset_envelope.result()))
    profile, vocals = tempo.result(), singing.result()
    # The end of a song counts most for mixing, so its bar lines are used
    grid = profile["tail"]
    return {
        **profile,
        "loudness": loudness.result(),
        "energy": energy.result(),
        "vocal_activity": vocals,
        "structure": classify_structure(mono, sr, grid["bpm"], grid["downbeat"], vocals["vocal_segments"]),
    }


def _profile_file(track_id: int) -> Path:
    return settings.analysis_path_resolved / f"{track_id}.mix.json"


def save_mix_profile(track_id: int, file_path: Path, profile: dict[str, Any], source: str | None = None) -> None:
    """Cache a profile next to the track's other analysis files."""
    target = _profile_file(track_id)
    target.parent.mkdir(parents=True, exist_ok=True)
    partial = target.with_suffix(".tmp")
    partial.write_text(json.dumps({**profile, "source": source or file_path.name}), encoding="utf-8")
    partial.replace(target)


def load_mix_profile(track_id: int, file_path: Path, source: str | None = None) -> dict[str, Any] | None:
    """Return the cached profile, or None if it is missing, outdated, or for another file.

    ``source`` names the contents of the file, by default the file's own name.
    """
    try:
        profile = json.loads(_profile_file(track_id).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
    # Track IDs are reused after a deletion, so the file has to match too
    current = profile.get("version") == PROFILE_VERSION and profile.get("source") == (source or file_path.name)
    return profile if current else None


def ensure_mix_profile(track_id: int, file_path: Path, source: str | None = None) -> dict[str, Any] | None:
    """Return the track's profile, analyzing the file when there is none yet."""
    profile = load_mix_profile(track_id, file_path, source)
    if profile or not file_path.is_file():
        return profile
    try:
        with ThreadPoolExecutor(STEPS_AT_ONCE) as steps:
            loudness = steps.submit(measure_loudness, file_path)
            y, sr = librosa.load(str(file_path), sr=SAMPLE_RATE, mono=False)
            # The audio is in memory now, which is the slow part of drawing it
            mono = y.mean(axis=0) if y.ndim == 2 else y
            onset_envelope = steps.submit(librosa.onset.onset_strength, y=mono, sr=sr)
            profile = profile_song(y, int(sr), steps, loudness, onset_envelope)
        save_deck_waveform(track_id, file_path, build_deck_waveform(mono, int(sr)), source)
    except Exception:
        logger.exception("Could not build a mix profile for track %d", track_id)
        return None
    save_mix_profile(track_id, file_path, profile, source)
    return profile

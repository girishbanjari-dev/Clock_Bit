"""AutoMix AI — Song Structure.

Splits a song where its sound changes, on bar lines, and names the parts from how
loud they are, whether they are sung, and which of them return.
"""

from typing import Any

import librosa
import numpy as np

SAMPLE_RATE = 22050
HOP = 2048
# Bars compared on each side of a possible boundary
KERNEL_BARS = 8
SHORTEST_BARS = 4
SHORTEST_EDGE_BARS = 2
# A change of level by this much counts about as much as a change of sound
LEVEL_SCALE_DB = 10.0
# Boundaries must stand out this much, in standard deviations of the novelty curve
NOVELTY_THRESHOLD = -0.3
SUNG_SHARE = 0.4
# Levels relative to the song's usual one, in dB
QUIET_DB = -5.0
BUILD_UP_DB = 2.5
DROP_DB = -1.0
PHRASE_BARS = 4
# Share of the changes that must fall on the same bar of four to trust the phrasing
PHRASE_CONFIDENCE = 0.6
# What sets a chorus apart from a verse: how much returning counts next to loudness,
# and the share of sung parts that rank below it
RETURN_WEIGHT = 0.5
CHORUS_RANK = 0.5


def _bar_lines(duration: float, bpm: float, first_bar: float) -> np.ndarray:
    bar = 240.0 / max(40.0, bpm)
    start = first_bar % bar
    lines = np.arange(start, duration, bar)
    edges = [0.0] if start > 0.05 else []
    lines = np.concatenate([edges, lines])
    if len(lines) and duration - lines[-1] < bar * 0.5:
        lines = lines[:-1]
    return np.append(lines, duration)


def _describe_bars(y: np.ndarray, lines: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Return the sound of each bar (timbre and harmony) and its level in dB."""
    power = np.abs(librosa.stft(y, n_fft=4096, hop_length=HOP)) ** 2
    mel = librosa.feature.melspectrogram(S=power, sr=SAMPLE_RATE, n_mels=64)
    timbre = librosa.feature.mfcc(S=librosa.power_to_db(mel), n_mfcc=13)[1:]
    harmony = librosa.feature.chroma_stft(S=power, sr=SAMPLE_RATE, tuning=0.0)
    marks = np.clip((lines * SAMPLE_RATE / HOP).astype(int), 0, power.shape[1] - 1)
    total = power.sum(axis=0)

    def per_bar(values: np.ndarray) -> np.ndarray:
        return np.array([values[..., a : max(a + 1, b)].mean(axis=-1) for a, b in zip(marks[:-1], marks[1:])])

    level = 10.0 * np.log10(per_bar(total) + 1e-9)
    chroma = per_bar(harmony)
    chroma /= np.linalg.norm(chroma, axis=1, keepdims=True) + 1e-9
    mfcc = per_bar(timbre)
    mfcc = (mfcc - mfcc.mean(axis=0)) / (mfcc.std(axis=0) + 1e-6)
    return np.hstack([mfcc / np.sqrt(mfcc.shape[1]), chroma]), level


def _novelty(sound: np.ndarray) -> np.ndarray:
    """How much the music before each bar differs from the music after it."""
    distance = np.linalg.norm(sound[:, None] - sound[None], axis=2)
    alike = np.exp(-distance / (np.median(distance) + 1e-9))
    # Short pieces have too few bars for the full comparison
    size = max(2, min(KERNEL_BARS, len(sound) // 4))
    offsets = np.arange(-size, size) + 0.5
    taper = np.exp(-0.5 * (offsets / (size / 2)) ** 2)
    kernel = np.outer(taper, taper) * np.sign(np.outer(offsets, offsets))
    padded = np.pad(alike, size, mode="edge")
    count = len(sound)
    curve = np.array([(padded[i : i + 2 * size, i : i + 2 * size] * kernel).sum() for i in range(count)])
    return (curve - curve.mean()) / (curve.std() + 1e-9)


def _pick_boundaries(novelty: np.ndarray) -> list[int]:
    """Strongest changes first, keeping every part at least SHORTEST_BARS long.

    An intro or ending may be shorter.
    """
    count = len(novelty)

    def fits(bar: int) -> bool:
        inside = all(abs(bar - other) >= SHORTEST_BARS for other in chosen if 0 < other < count)
        return inside and SHORTEST_EDGE_BARS <= bar <= count - SHORTEST_EDGE_BARS

    chosen = [0, count]
    for bar in np.argsort(-novelty):
        if novelty[bar] < NOVELTY_THRESHOLD:
            break
        peak = novelty[bar] >= novelty[max(0, bar - 1) : bar + 2].max()
        if peak and fits(int(bar)):
            chosen.append(int(bar))
    return sorted(chosen)


def _find_phrase(novelty: np.ndarray, bounds: list[int]) -> int | None:
    """Return a bar that opens a phrase, judging by where the music changes."""
    inner = np.array(bounds[1:-1])
    if len(inner) < 4:
        return None
    weight = novelty[inner] - novelty[inner].min() + 0.1
    share = np.bincount(inner % PHRASE_BARS, weights=weight, minlength=PHRASE_BARS) / weight.sum()
    best = int(share.argmax())
    if share[best] < PHRASE_CONFIDENCE:
        return None
    return int(inner[inner % PHRASE_BARS == best][-1])


def classify_structure(
    y: np.ndarray,
    sr: int,
    bpm: float = 120.0,
    first_bar: float = 0.0,
    vocal_segments: list[dict[str, float]] | None = None,
) -> dict[str, Any]:
    """Segment a song into labelled sections.

    Args:
        y: Mono samples.
        sr: Sample rate.
        bpm: Tempo of the song.
        first_bar: Time of any bar line.
        vocal_segments: Spans that are sung, from the vocal detector.

    Returns:
        Dict containing:
            - sections (list[dict]): start, end, label, energy (0-100) and vocals
              (share of the section that is sung)
            - intro_end (float): When the song proper begins
            - outro_start (float): When its ending begins
            - drop_points (list[float]): Starts of the strongest sections
            - phrase_start (float | None): A bar line that opens a four-bar phrase,
              if the song clearly moves in them
    """
    if sr != SAMPLE_RATE:
        y = librosa.resample(y, orig_sr=sr, target_sr=SAMPLE_RATE)
    duration = len(y) / SAMPLE_RATE
    if duration <= 10.0:
        return {
            "sections": [{"start": 0.0, "end": round(duration, 2), "label": "Main", "energy": 50.0, "vocals": 0.0}],
            "intro_end": 0.0,
            "outro_start": round(max(0.0, duration - 5.0), 2),
            "drop_points": [],
            "phrase_start": None,
        }

    lines = _bar_lines(duration, bpm, first_bar)
    sound, level = _describe_bars(y, lines)
    dynamics = np.clip((level - np.median(level)) / LEVEL_SCALE_DB, -2.0, 2.0)[:, None]
    novelty = _novelty(np.hstack([sound, dynamics]))
    bounds = _pick_boundaries(novelty)
    phrase = _find_phrase(novelty, bounds)
    if len(bounds) < 3:
        bounds = [0, max(1, len(level) // 2), len(level)]

    vocals = vocal_segments or []

    def sung(start: float, end: float) -> float:
        total = sum(max(0.0, min(v["end"], end) - max(v["start"], start)) for v in vocals)
        return total / max(end - start, 1e-6)

    usual = float(np.percentile(level, 70))
    sections = []
    for a, b in zip(bounds[:-1], bounds[1:]):
        start, end = float(lines[a]), float(lines[b])
        loud = float(10 * np.log10(np.mean(10 ** (level[a:b] / 10)))) - usual
        sections.append({
            "start": round(start, 2),
            "end": round(end, 2),
            "energy": round(float(np.clip(100 + 5 * (loud - 1.0), 0, 100)), 1),
            "vocals": round(sung(start, end), 2),
            "_loud": loud,
            "_sound": sound[a:b].mean(axis=0),
            "_rise": float(level[max(a, b - 2) : b].mean() - level[a : a + 2].mean()),
        })
    _name_sections(sections)

    body = [s for s in sections if s["label"] not in ("Intro", "Outro")] or sections
    for section in sections:
        for key in ("_loud", "_sound", "_rise"):
            section.pop(key)
    return {
        "sections": sections,
        "intro_end": body[0]["start"],
        "outro_start": body[-1]["end"] if body[-1]["end"] < duration - 0.5 else round(max(0.0, duration - 8.0), 2),
        "drop_points": [s["start"] for s in sections if s["label"] in ("Chorus", "Drop")],
        "phrase_start": None if phrase is None else round(float(lines[phrase]), 3),
    }


def _name_sections(sections: list[dict[str, Any]]) -> None:
    """Label sections in place."""
    count = len(sections)
    sounds = np.array([s["_sound"] for s in sections])
    distance = np.linalg.norm(sounds[:, None] - sounds[None], axis=2)
    others = distance[~np.eye(count, dtype=bool)]
    close = distance < (np.percentile(others, 25) if len(others) else 0.0)
    returns = (close.sum(axis=1) - 1) / max(1, count - 1)
    loud = np.array([s["_loud"] for s in sections])
    is_sung = np.array([s["vocals"] >= SUNG_SHARE for s in sections])
    # A chorus is sung, among the loudest parts, and comes back
    strength = loud / (loud.std() + 1e-6) + returns / (returns.std() + 1e-6) * RETURN_WEIGHT
    typical = np.quantile(strength[is_sung], CHORUS_RANK) if is_sung.any() else np.inf

    for i, section in enumerate(sections):
        if is_sung[i]:
            label = "Chorus" if strength[i] > typical and loud[i] > QUIET_DB else "Verse"
        elif loud[i] < QUIET_DB:
            label = "Breakdown"
        else:
            label = "Drop" if loud[i] > DROP_DB else "Instrumental"
        section["label"] = label
    for i in range(count - 1):
        climbs = sections[i]["_rise"] > BUILD_UP_DB and loud[i + 1] > loud[i] + BUILD_UP_DB
        if sections[i]["label"] in ("Verse", "Instrumental", "Breakdown") and climbs:
            sections[i]["label"] = "Build-up"
    # The edges of a song, as long as nobody is singing yet or any more
    if count > 2:
        if not is_sung[0]:
            sections[0]["label"] = "Intro"
        if not is_sung[-1] or loud[-1] < QUIET_DB:
            sections[-1]["label"] = "Outro"

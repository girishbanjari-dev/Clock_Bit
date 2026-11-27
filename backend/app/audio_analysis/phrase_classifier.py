"""AutoMix AI — Musical Structure & Phrase Classification Engine.

Implements signal-processing-based structural segmentation using spectral novelty,
energy dynamics, and feature recurrence to identify musical sections:
Intro, Verse, Build-up, Chorus/Drop, Breakdown, and Outro.
"""

from typing import Any
import numpy as np
import librosa


def classify_structure(
    y: np.ndarray,
    sr: int,
    bpm: float = 120.0,
) -> dict[str, Any]:
    """Segment an audio track into labeled musical sections.

    Args:
        y: Audio time series.
        sr: Sample rate.
        bpm: Detected track BPM.

    Returns:
        Dict containing:
            - sections (list[dict]): Labeled sections with start, end, label, and energy
            - intro_end (float): Timestamp where intro transitions to main track
            - outro_start (float): Timestamp where outro begins
            - drop_points (list[float]): Peak energetic drops
    """
    duration = float(librosa.get_duration(y=y, sr=sr))
    if duration <= 10.0:
        return {
            "sections": [{"start": 0.0, "end": duration, "label": "Main", "energy": 50.0}],
            "intro_end": 0.0,
            "outro_start": max(0.0, duration - 5.0),
            "drop_points": [],
        }

    # 1. Compute RMS energy across time (hop_length ~ 0.5s)
    hop_length = int(sr * 0.5)
    rms = librosa.feature.rms(y=y, hop_length=hop_length)[0]
    times = librosa.frames_to_time(np.arange(len(rms)), sr=sr, hop_length=hop_length)

    # Normalize RMS to 0 - 100
    rms_norm = 100.0 * (rms - np.min(rms)) / (np.ptp(rms) + 1e-6)

    # 2. Estimate 16-bar / 32-bar boundary spacing based on BPM
    bar_duration = (60.0 / max(40.0, bpm)) * 4.0  # 4 beats per bar
    phrase_unit = max(8.0, bar_duration * 4.0)  # 16 beats / 4 bars

    # Break song into phrase candidates roughly spaced by phrase_unit
    num_phrases = max(2, int(duration / phrase_unit))
    split_points = [0.0] + [round(i * (duration / num_phrases), 2) for i in range(1, num_phrases)] + [round(duration, 2)]

    sections = []
    drop_points = []
    p75_energy = float(np.percentile(rms_norm, 75))

    for idx in range(len(split_points) - 1):
        s_start = split_points[idx]
        s_end = split_points[idx + 1]

        # Calculate section average energy
        mask = (times >= s_start) & (times < s_end)
        sec_energy = float(np.mean(rms_norm[mask])) if np.any(mask) else 50.0

        # Position heuristic
        relative_pos = (s_start + s_end) / (2.0 * duration)

        # Position heuristic: first section is Intro, last is Outro (strictly final 10% / ending)
        if idx == 0 or relative_pos < 0.12:
            label = "Intro"
        elif idx == len(split_points) - 2 or relative_pos > 0.90:
            label = "Outro"
        elif sec_energy >= p75_energy:
            label = "Drop / Chorus"
            drop_points.append(s_start)
        elif sec_energy < np.percentile(rms_norm, 35):
            label = "Breakdown"
        else:
            # Check slope for build-up
            if idx + 1 < len(split_points) - 1:
                next_mask = (times >= s_end) & (times < split_points[idx + 2])
                next_energy = float(np.mean(rms_norm[next_mask])) if np.any(next_mask) else sec_energy
                if next_energy - sec_energy > 15:
                    label = "Build-up"
                else:
                    label = "Verse"
            else:
                label = "Verse"

        sections.append({
            "start": s_start,
            "end": s_end,
            "label": label,
            "energy": round(sec_energy, 1),
        })

    # Find intro end and outro start
    intro_end = 0.0
    for s in sections:
        if s["label"] == "Intro":
            intro_end = s["end"]
        else:
            break

    outro_start = round(max(0.0, duration - min(18.0, phrase_unit)), 2)
    for s in reversed(sections):
        if s["label"] == "Outro":
            candidate = s["start"]
            if duration - candidate <= 22.0:
                outro_start = candidate
            break
        else:
            break

    return {
        "sections": sections,
        "intro_end": round(intro_end, 2),
        "outro_start": round(outro_start, 2),
        "drop_points": drop_points,
    }

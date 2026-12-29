"""AutoMix AI — AutoMix: decides how two songs blend into each other.

When both songs have a steady beat and similar tempos, they are locked together
bar on bar while the tempo glides from the first song's to the second's, so each
is only ever stretched by part of the difference. Otherwise forcing a match would
sound worse than none, and the songs trade places in a short, soft fade.
"""

import math
from typing import Any

# Beyond this difference, stretching either song becomes obvious
MAX_TEMPO_GAP = 0.16
# Within this difference a long blend stays natural
CLOSE_TEMPO_GAP = 0.08
CLASHING_KEYS_SCORE = 80.0
LONGEST_BLEND_SECONDS = 24.0

BLEND_BEATS = {"smooth": (32, 32), "balanced": (32, 16), "energetic": (16, 8)}
FADE_SECONDS = {"smooth": 8.0, "balanced": 6.0, "energetic": 4.0}

BASS_CUT_DB = -24.0
VOCAL_DUCK_DB = -9.0


def match_tempo(outgoing_bpm: float, incoming_bpm: float) -> tuple[float, float]:
    """Count the incoming song in half or double time if that sits closer.

    Returns:
        The incoming tempo as counted, and its relative gap to the outgoing one.
    """
    counted = min(
        (incoming_bpm * factor for factor in (1.0, 2.0, 0.5)),
        key=lambda bpm: abs(math.log(bpm / outgoing_bpm)),
    )
    return counted, abs(counted / outgoing_bpm - 1.0)


def _time_of_beat(beat: float, start_bpm: float, end_bpm: float, duration: float) -> float:
    """When a beat falls, while the tempo glides evenly from one BPM to another."""
    slope = (end_bpm - start_bpm) / duration
    if abs(slope) < 1e-6:
        return beat * 60.0 / start_bpm
    return (math.sqrt(start_bpm**2 + 2.0 * slope * beat * 60.0) - start_bpm) / slope


def plan_blend(
    outgoing: dict[str, Any],
    incoming: dict[str, Any],
    harmonic_score: float,
    style: str = "balanced",
    target_duration: float | None = None,
    beat_matching: bool = True,
) -> dict[str, Any]:
    """Choose where and for how long two songs overlap.

    Args:
        outgoing: Mix profile of the song that is ending.
        incoming: Mix profile of the song that follows.
        harmonic_score: Key compatibility, 0 to 100.
        style: 'smooth', 'balanced' or 'energetic'.
        target_duration: Requested length in seconds; chosen automatically if None.
        beat_matching: Whether the listener wants beats lined up at all.

    Returns:
        Dict with cues, duration, bass swap timing and, for matched blends, tempos.
    """
    tail, head = outgoing["tail"], incoming["head"]
    counted, gap = match_tempo(tail["bpm"], head["bpm"])
    longest = min(outgoing["duration"], incoming["duration"]) / 4.0

    matchable = tail["steady"] and head["steady"] and gap <= MAX_TEMPO_GAP
    if beat_matching and matchable:
        average = (tail["bpm"] + counted) / 2.0
        if target_duration:
            beats = max(8, round(target_duration * average / 240.0) * 4)
        else:
            long, short = BLEND_BEATS.get(style, BLEND_BEATS["balanced"])
            beats = long if harmonic_score >= CLASHING_KEYS_SCORE and gap <= CLOSE_TEMPO_GAP else short
            longest = min(longest, LONGEST_BLEND_SECONDS)
        while beats > 8 and beats * 60.0 / average > longest:
            beats -= 4
        duration = beats * 60.0 / average
        bar = 240.0 / tail["bpm"]
        # The last quarter may run over the fade-out, but never past the file
        end = min(outgoing["duration"] - 0.3, outgoing["music_end"] + duration * 0.25)
        cue = tail["downbeat"] + math.floor((end - duration - tail["downbeat"]) / bar) * bar
        if cue > 0:
            swap = _time_of_beat(beats / 2, tail["bpm"], counted, duration)
            return {
                "beat_matched": True,
                "beats": beats,
                "outgoing_bpm": tail["bpm"],
                "incoming_bpm": round(counted, 3),
                "tempo_gap": gap,
                "duration": duration,
                "outgoing_start_cue": cue,
                "incoming_start_cue": head["downbeat"],
                "swap_time": swap,
                "swap_length": 60.0 / average / 2.0,
            }

    duration = min(target_duration or FADE_SECONDS.get(style, FADE_SECONDS["balanced"]), longest)
    end = min(outgoing["duration"] - 0.3, outgoing["music_end"] + duration * 0.4)
    return {
        "beat_matched": False,
        "beats": None,
        "outgoing_bpm": None,
        "incoming_bpm": None,
        "tempo_gap": gap,
        "matchable": matchable,
        "duration": duration,
        "outgoing_start_cue": max(0.0, end - duration),
        "incoming_start_cue": incoming["audible_start"],
        "swap_time": duration / 2.0,
        "swap_length": duration / 4.0,
    }


def build_eq_automation(
    blend: dict[str, Any], bass_management: bool = True, duck_vocals: bool = False
) -> list[dict[str, Any]]:
    """EQ moves for a blend, to be ramped from one point to the next.

    Only one song carries the bass at a time: two basslines at once turn to mud.
    """
    cut = BASS_CUT_DB if bass_management else 0.0
    quiet_mid = VOCAL_DUCK_DB if duck_vocals else -3.0
    swap, half = blend["swap_time"], blend["swap_length"] / 2.0

    def point(time: float, a: tuple[float, float, float], b: tuple[float, float, float]) -> dict[str, Any]:
        bands = ("low", "mid", "high")
        return {"time_offset": round(time, 3), "deck_a": dict(zip(bands, a)), "deck_b": dict(zip(bands, b))}

    flat = (0.0, 0.0, 0.0)
    return [
        point(0.0, flat, (cut, quiet_mid, -4.0)),
        point(swap - half, flat, (cut, quiet_mid, 0.0)),
        point(swap + half, (cut, quiet_mid, 0.0), flat),
        point(blend["duration"], (cut, -12.0, -8.0), flat),
    ]


def describe_blend(blend: dict[str, Any]) -> str:
    """Explain the choice in one sentence for the listener."""
    if blend["beat_matched"]:
        start, end = blend["outgoing_bpm"], blend["incoming_bpm"]
        glide = "at the same tempo" if blend["tempo_gap"] < 0.002 else f"gliding from {start:.0f} to {end:.0f} BPM"
        return f"Beats and bars line up for {blend['beats']} beats, {glide}."
    if blend["matchable"]:
        return "The songs trade places in a short fade."
    if blend["tempo_gap"] > MAX_TEMPO_GAP:
        return "The tempos are too far apart to match cleanly, so the songs trade places in a short fade."
    return "One of the songs has no steady beat here, so they trade places in a short fade."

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

# Up to this point of a blend the outgoing song is still close to full volume
STILL_FULL = 0.35
SHORTER_FADES = (4.0, 2.5)
# A better blend is worth this many seconds of disturbed singing
VOCAL_TOLERANCE = 0.75

BASS_CUT_DB = -24.0
VOCAL_DUCK_DB = -9.0

Span = tuple[float, float]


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


def _overlap(spans: list[Span], start: float, end: float) -> float:
    """Seconds of the given spans that fall between two times."""
    return sum(max(0.0, min(b, end) - max(a, start)) for a, b in spans)


def _shared_singing(outgoing: list[Span], incoming: list[Span], cue: float, into: float, duration: float) -> float:
    """Seconds in which both songs are sung at once during a blend."""
    return sum(
        _overlap(outgoing, max(cue, a - into + cue), min(cue + duration, b - into + cue))
        for a, b in incoming
        if b > into and a < into + duration
    )


def _vocal_conflict(blend: dict[str, Any], outgoing: list[Span] | None, incoming: list[Span] | None) -> tuple[float, float]:
    """How much a blend disturbs the singing.

    Returns:
        Seconds of the outgoing song's singing that are faded away, and seconds in
        which both songs are sung at once. Unknown vocals count as no conflict.
    """
    cue, duration = blend["outgoing_start_cue"], blend["duration"]
    faded = _overlap(outgoing or [], cue + duration * STILL_FULL, math.inf)
    shared = _shared_singing(outgoing or [], incoming or [], cue, blend["incoming_start_cue"], duration)
    return faded, shared


def _matched_blends(
    outgoing: dict[str, Any], incoming: dict[str, Any], counted: float, gap: float, preferred: int, longest: float
) -> list[dict[str, Any]]:
    """Beat-matched blends that fit the songs, most preferred first."""
    tail, head = outgoing["tail"], incoming["head"]
    average = (tail["bpm"] + counted) / 2.0
    bar = 240.0 / tail["bpm"]
    while preferred > 8 and preferred * 60.0 / average > longest:
        preferred -= 4

    blends = []
    for beats in [preferred, *(b for b in (16, 8) if b < preferred)]:
        duration = beats * 60.0 / average
        # The last quarter may run over the fade-out, but never past the file
        usual_end = min(outgoing["duration"] - 0.3, outgoing["music_end"] + duration * 0.25)
        latest_end = min(outgoing["duration"] - 0.3, outgoing["music_end"] + duration * 0.5)
        cue = tail["downbeat"] + math.floor((usual_end - duration - tail["downbeat"]) / bar) * bar
        while cue + duration <= latest_end:
            if cue > 0:
                blends.append({
                    "beat_matched": True,
                    "beats": beats,
                    "outgoing_bpm": tail["bpm"],
                    "incoming_bpm": round(counted, 3),
                    "tempo_gap": gap,
                    "duration": duration,
                    "outgoing_start_cue": cue,
                    "incoming_start_cue": head["downbeat"],
                    "swap_time": _time_of_beat(beats / 2, tail["bpm"], counted, duration),
                    "swap_length": 60.0 / average / 2.0,
                })
            cue += bar
    return blends


def _fades(
    outgoing: dict[str, Any], incoming: dict[str, Any], gap: float, matchable: bool, preferred: float
) -> list[dict[str, Any]]:
    """Plain fades that fit the songs, most preferred first."""
    fades = []
    for duration in [preferred, *(d for d in SHORTER_FADES if d < preferred)]:
        for overrun in (0.4, 0.8):
            end = min(outgoing["duration"] - 0.3, outgoing["music_end"] + duration * overrun)
            fades.append({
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
            })
    return fades


def plan_blend(
    outgoing: dict[str, Any],
    incoming: dict[str, Any],
    harmonic_score: float,
    style: str = "balanced",
    target_duration: float | None = None,
    beat_matching: bool = True,
    outgoing_vocals: list[Span] | None = None,
    incoming_vocals: list[Span] | None = None,
) -> dict[str, Any]:
    """Choose where and for how long two songs overlap.

    Args:
        outgoing: Mix profile of the song that is ending.
        incoming: Mix profile of the song that follows.
        harmonic_score: Key compatibility, 0 to 100.
        style: 'smooth', 'balanced' or 'energetic'.
        target_duration: Requested length in seconds; chosen automatically if None.
        beat_matching: Whether the listener wants beats lined up at all.
        outgoing_vocals: When the ending song is sung, or None if unknown.
        incoming_vocals: When the following song is sung, or None if unknown.

    Returns:
        Dict with cues, duration, bass swap timing and, for matched blends, tempos.
        'faded_vocals' and 'shared_vocals' say how many seconds of singing it
        disturbs, and are None when the vocals of the songs aren't known.
    """
    tail, head = outgoing["tail"], incoming["head"]
    counted, gap = match_tempo(tail["bpm"], head["bpm"])
    longest = min(outgoing["duration"], incoming["duration"]) / 4.0

    options: list[dict[str, Any]] = []
    matchable = tail["steady"] and head["steady"] and gap <= MAX_TEMPO_GAP
    if beat_matching and matchable:
        if target_duration:
            beats = max(8, round(target_duration * (tail["bpm"] + counted) / 480.0) * 4)
        else:
            long, short = BLEND_BEATS.get(style, BLEND_BEATS["balanced"])
            beats = long if harmonic_score >= CLASHING_KEYS_SCORE and gap <= CLOSE_TEMPO_GAP else short
            longest = min(longest, LONGEST_BLEND_SECONDS)
        options = _matched_blends(outgoing, incoming, counted, gap, beats, longest)
    if not options:
        fade = min(target_duration or FADE_SECONDS.get(style, FADE_SECONDS["balanced"]), longest)
        options = _fades(outgoing, incoming, gap, matchable, fade)
    if target_duration:
        # A length chosen by the listener is kept; only the start may move
        options = [o for o in options if o["duration"] == options[0]["duration"]]

    conflicts = [sum(_vocal_conflict(o, outgoing_vocals, incoming_vocals)) for o in options]
    least = min(conflicts)
    blend = next(o for o, c in zip(options, conflicts) if c <= least + VOCAL_TOLERANCE)

    faded, shared = _vocal_conflict(blend, outgoing_vocals, incoming_vocals)
    blend["faded_vocals"] = None if outgoing_vocals is None else faded
    blend["shared_vocals"] = None if outgoing_vocals is None or incoming_vocals is None else shared
    return blend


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


def describe_vocals(blend: dict[str, Any]) -> str | None:
    """Say how the blend treats the singing, when that is known."""
    faded, shared = blend.get("faded_vocals"), blend.get("shared_vocals")
    if faded is None:
        return None
    if faded + (shared or 0.0) <= 0.5:
        return "Timed from the lyrics to stay clear of the singing."
    return "The singing runs to the very end, so the blend overlaps it as little as it can."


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

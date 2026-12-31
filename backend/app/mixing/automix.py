"""AutoMix AI — AutoMix: decides how two songs blend into each other.

When both songs have a steady beat and similar tempos, they are locked together
bar on bar while the tempo glides from the first song's to the second's, so each
is only ever stretched by part of the difference. Otherwise forcing a match would
sound worse than none, and one song hands over to the other instead.

Transition types:
    bass_swap  Beats locked; the bassline changes hands halfway.
    filter     Beats locked, but the keys clash: each song is thinned out in turn.
    breakdown  The next song builds up under the quiet ending of the first.
    echo       Tempos too far apart: the first song stops on a bar line and echoes
               away while the next one starts.
    loop       The song is sung to its end: it stays on a few of its bars without
               vocals, thinner and thinner, while the next one arrives.
    soft_fade  A short, plain fade when nothing else fits.

The loop, and not mixing twice in a row in the same way, are ideas from
apple-music-rust (see THIRD_PARTY.md).
"""

import math
from typing import Any

# Beyond this difference, stretching either song becomes obvious
MAX_TEMPO_GAP = 0.16
# Within this difference a long blend stays natural
CLOSE_TEMPO_GAP = 0.08
CLASHING_KEYS_SCORE = 80.0
# Below this even a short overlap of melodies sounds wrong
FILTER_KEYS_SCORE = 60.0
LONGEST_BLEND_SECONDS = 24.0

BLEND_BEATS = {"smooth": (32, 32), "balanced": (32, 16), "energetic": (16, 8)}
FADE_SECONDS = {"smooth": 8.0, "balanced": 6.0, "energetic": 4.0}

# Up to this point of a blend the outgoing song is still close to full volume
STILL_FULL = 0.35
# Intros quieter than this are laid over the outgoing song, which stays up longer:
# fading both at once would leave a hole in the middle
QUIET_OPENING_DB = -10.0
STILL_FULL_OVERLAY = 0.65
SWAP_POINT = 0.5
SWAP_POINT_OVERLAY = 0.75
PHRASE_BARS = 4
# A blend may start this many bars early to land on a phrase, which is always enough
EARLIEST_FOR_PHRASE = PHRASE_BARS - 1
SHORTER_FADES = (4.0, 2.5)
# Endings that stay quiet at least this long count as a breakdown
QUIET_ENDING_SECONDS = 5.0
LONGEST_BREAKDOWN_FADE = 12.0
# Songs that open quieter than this would leave a hole after an echo
STRONG_OPENING_DB = -12.0
ECHO_BLEND_SECONDS = 1.0
# How far back a loop may come from, how much of it may be sung, and how lively its
# part of the song has to be
LOOP_SEARCH_SECONDS = 90.0
# Bar lines worked out from the end of a song only hold this far if its tempo drifts
LOOP_SEARCH_DRIFTING = 40.0
LOOP_SUNG_SHARE = 0.04
LOOP_LEAST_ENERGY = 55.0
LOOP_BARS = (4, 2, 1)
LOOP_BLEND_BEATS = 16
ECHO_LEAD_BEATS = 1.0
ECHO_DELAY_BEATS = 0.75
# A better blend is worth this many seconds of disturbed singing
VOCAL_TOLERANCE = 0.75

# High-pass settings, in Hz; the lowest one is inaudible
FILTER_OPEN = 10.0
FILTER_THIN = 350.0
FILTER_GONE = 2500.0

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
    if blend["type"] in ("echo", "loop"):
        return _overlap(outgoing or [], cue, math.inf), 0.0
    still_full = STILL_FULL_OVERLAY if blend["shape"] == "overlay" else STILL_FULL
    faded = _overlap(outgoing or [], cue + duration * still_full, math.inf)
    shared = _shared_singing(outgoing or [], incoming or [], cue, blend["incoming_start_cue"], duration)
    return faded, shared


def _quiet_ending(song: dict[str, Any]) -> float:
    """Length of the stretch where a song has calmed down but not yet ended."""
    return song["music_end"] - song["strong_end"]


def _shape(incoming: dict[str, Any]) -> tuple[str, float]:
    """How the volumes should move for this incoming song, and when to swap the bass."""
    if incoming["opening_db"] < QUIET_OPENING_DB:
        return "overlay", SWAP_POINT_OVERLAY
    return "blend", SWAP_POINT


def _bar_before(tail: dict[str, Any], time: float) -> float:
    """The last bar line of the ending at or before a time."""
    bar = 240.0 / tail["bpm"]
    return tail["downbeat"] + math.floor((time - tail["downbeat"]) / bar) * bar


def _on_phrase(song: dict[str, Any], cue: float) -> bool:
    """Whether a four-bar phrase begins at this bar line."""
    start = song.get("structure", {}).get("phrase_start")
    if start is None:
        return False
    phrases = (cue - start) * song["tail"]["bpm"] / (240.0 * PHRASE_BARS)
    return abs(phrases - round(phrases)) * PHRASE_BARS < 0.25


def _matched_blends(
    outgoing: dict[str, Any],
    incoming: dict[str, Any],
    counted: float,
    gap: float,
    preferred: int,
    longest: float,
    style: str,
) -> list[dict[str, Any]]:
    """Beat-matched blends that fit the songs, most preferred first."""
    tail, head = outgoing["tail"], incoming["head"]
    average = (tail["bpm"] + counted) / 2.0
    bar = 240.0 / tail["bpm"]
    shape, swap_point = _shape(incoming)
    while preferred > 8 and preferred * 60.0 / average > longest:
        preferred -= 4

    def blend(kind: str, beats: int, cue: float) -> dict[str, Any]:
        duration = beats * 60.0 / average
        return {
            "type": kind,
            "shape": shape,
            "beat_matched": True,
            "beats": beats,
            "outgoing_bpm": tail["bpm"],
            "incoming_bpm": round(counted, 3),
            "tempo_gap": gap,
            "duration": duration,
            "outgoing_start_cue": cue,
            "incoming_start_cue": head["downbeat"],
            "swap_time": _time_of_beat(beats * swap_point, tail["bpm"], counted, duration),
            "swap_length": 60.0 / average / 2.0,
        }

    blends = []
    quiet = _quiet_ending(outgoing)
    if quiet >= QUIET_ENDING_SECONDS:
        # Reach across the quiet ending, so the energy never drops out
        beats = max(8, min(32, int((quiet + bar) * average / 240.0) * 4))
        cue = _bar_before(tail, outgoing["strong_end"])
        if cue > 0 and cue + beats * 60.0 / average <= outgoing["duration"] - 0.3:
            blends.append(blend("breakdown", beats, cue))
    for beats in [preferred, *(b for b in (16, 8) if b < preferred)]:
        duration = beats * 60.0 / average
        # The last part may run over the fade-out, but never past the file. A quiet
        # intro can't cover for a song that has already faded, so it starts sooner.
        usual, latest = (0.0, 0.4) if shape == "overlay" else (0.25, 0.5)
        usual_end = min(outgoing["duration"] - 0.3, outgoing["music_end"] + duration * usual)
        latest_end = min(outgoing["duration"] - 0.3, outgoing["music_end"] + duration * latest)
        usual_cue = _bar_before(tail, usual_end - duration)
        later = int(max(0.0, latest_end - duration - usual_cue) / bar)
        cues = [usual_cue + n * bar for n in range(later + 1)]
        phrases = [c for c in (usual_cue + n * bar for n in range(-EARLIEST_FOR_PHRASE, later + 1)) if _on_phrase(outgoing, c)]
        if phrases:
            nearest = min(phrases, key=lambda c: abs(c - usual_cue))
            cues = [nearest, *(c for c in cues if c != nearest)]
        blends += [blend(style, beats, c) for c in cues if c > 0]
    return blends


def _loop_outs(
    outgoing: dict[str, Any], incoming: dict[str, Any], counted: float, gap: float, vocals: list[Span] | None
) -> list[dict[str, Any]]:
    """Ways to hold a song that is sung to its end on some of its bars without vocals."""
    if not vocals or gap > CLOSE_TEMPO_GAP:
        return []
    tail, head = outgoing["tail"], incoming["head"]
    bar = 240.0 / tail["bpm"]
    # From the first bar line after the last word, or the last one the song has
    last_word = max(end for _, end in vocals)
    cue = _bar_before(tail, min(last_word + bar * 0.95, outgoing["music_end"]))
    duration = LOOP_BLEND_BEATS * 60.0 / tail["bpm"]
    if cue <= 0 or cue > outgoing["duration"] - 0.3:
        return []

    sections = outgoing.get("structure", {}).get("sections", [])

    def lively(start: float, end: float) -> bool:
        middle = (start + end) / 2.0
        return any(
            s["start"] <= middle < s["end"] and s["energy"] >= LOOP_LEAST_ENERGY for s in sections
        )

    steady = outgoing["head"]["bpm"] == tail["bpm"]
    farthest = LOOP_SEARCH_SECONDS if steady else LOOP_SEARCH_DRIFTING
    for bars in LOOP_BARS:
        length = bars * bar
        # Whole loops back from the cue, so the place in the phrase stays the same
        start = cue - length
        while start > max(bar, cue - farthest):
            end = start + length
            clear = _overlap(vocals, start, end) <= LOOP_SUNG_SHARE * length
            if clear and end <= outgoing["strong_end"] and lively(start, end):
                return [{
                    "type": "loop",
                    "shape": "overlay",
                    "beat_matched": True,
                    "beats": LOOP_BLEND_BEATS,
                    "outgoing_bpm": tail["bpm"],
                    "incoming_bpm": round(counted, 3),
                    "tempo_gap": gap,
                    "duration": duration,
                    "outgoing_start_cue": cue,
                    "incoming_start_cue": head["downbeat"],
                    "swap_time": duration / 2.0,
                    "swap_length": 30.0 / tail["bpm"],
                    "loop": {"start": round(start, 4), "length": round(length, 4)},
                }]
            start -= length
    return []


def _echo_outs(outgoing: dict[str, Any], incoming: dict[str, Any], gap: float) -> list[dict[str, Any]]:
    """Cuts on a bar line near the end, where the first song echoes away."""
    tail, head = outgoing["tail"], incoming["head"]
    bar = 240.0 / tail["bpm"]
    cue = _bar_before(tail, outgoing["strong_end"] + 0.1)
    echoes = []
    while 0 < cue <= min(outgoing["music_end"], outgoing["duration"] - ECHO_BLEND_SECONDS - 0.3):
        echoes.append({
            "type": "echo",
            "shape": "cut",
            "beat_matched": False,
            "beats": None,
            "outgoing_bpm": tail["bpm"],
            "incoming_bpm": None,
            "tempo_gap": gap,
            "duration": ECHO_BLEND_SECONDS,
            "outgoing_start_cue": cue,
            "incoming_start_cue": head["downbeat"] if head["steady"] else incoming["audible_start"],
            "swap_time": 0.0,
            "swap_length": 0.0,
            "echo": {
                "delay": round(ECHO_DELAY_BEATS * 60.0 / tail["bpm"], 4),
                "lead": round(ECHO_LEAD_BEATS * 60.0 / tail["bpm"], 4),
            },
        })
        cue += bar
    return echoes


def _fades(outgoing: dict[str, Any], incoming: dict[str, Any], gap: float, preferred: float) -> list[dict[str, Any]]:
    """Plain fades that fit the songs, most preferred first."""
    shape, swap_point = _shape(incoming)

    def fade(kind: str, duration: float, start: float) -> dict[str, Any]:
        return {
            "type": kind,
            "shape": shape,
            "beat_matched": False,
            "beats": None,
            "outgoing_bpm": None,
            "incoming_bpm": None,
            "tempo_gap": gap,
            "duration": duration,
            "outgoing_start_cue": max(0.0, start),
            "incoming_start_cue": incoming["audible_start"],
            "swap_time": duration * swap_point,
            "swap_length": duration / 4.0,
        }

    fades = []
    quiet = _quiet_ending(outgoing)
    if quiet >= QUIET_ENDING_SECONDS:
        duration = min(quiet, LONGEST_BREAKDOWN_FADE)
        fades.append(fade("breakdown", duration, outgoing["strong_end"]))
    for duration in [preferred, *(d for d in SHORTER_FADES if d < preferred)]:
        for overrun in (0.0, 0.4, 0.8) if shape == "overlay" else (0.4, 0.8):
            end = min(outgoing["duration"] - 0.3, outgoing["music_end"] + duration * overrun)
            fades.append(fade("soft_fade", duration, end - duration))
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
    avoid_vocals: bool = True,
    last_type: str | None = None,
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
        avoid_vocals: Whether to plan around the singing, or only report on it.
        last_type: How the last mix was made, to vary where two ways fit.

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
        kind = "filter" if harmonic_score < FILTER_KEYS_SCORE or last_type == "bass_swap" else "bass_swap"
        options = _matched_blends(outgoing, incoming, counted, gap, beats, longest, kind)
        if not target_duration:
            options += _loop_outs(outgoing, incoming, counted, gap, outgoing_vocals)
    if not options:
        opens_strong = incoming["opening_db"] >= STRONG_OPENING_DB
        ends_strong = tail["steady"] and _quiet_ending(outgoing) < QUIET_ENDING_SECONDS
        if beat_matching and not target_duration and style != "smooth" and opens_strong and ends_strong:
            options = _echo_outs(outgoing, incoming, gap)
        fade = min(target_duration or FADE_SECONDS.get(style, FADE_SECONDS["balanced"]), longest)
        options += _fades(outgoing, incoming, gap, fade)
    if target_duration:
        # A length chosen by the listener is kept; only the start may move
        options = [o for o in options if o["type"] != "breakdown"]
        options = [o for o in options if o["duration"] == options[0]["duration"]]

    conflicts = [sum(_vocal_conflict(o, outgoing_vocals, incoming_vocals)) for o in options]
    least = min(conflicts)
    blend = options[0]
    if avoid_vocals:
        blend = next(o for o, c in zip(options, conflicts) if c <= least + VOCAL_TOLERANCE)

    faded, shared = _vocal_conflict(blend, outgoing_vocals, incoming_vocals)
    blend["matchable"] = matchable
    blend["on_phrase"] = tail["steady"] and _on_phrase(outgoing, blend["outgoing_start_cue"])
    blend["faded_vocals"] = None if outgoing_vocals is None else faded
    blend["shared_vocals"] = None if outgoing_vocals is None or incoming_vocals is None else shared
    return blend


def build_eq_automation(
    blend: dict[str, Any], bass_management: bool = True, duck_vocals: bool = False
) -> list[dict[str, Any]]:
    """EQ moves for a blend, to be ramped from one point to the next.

    Only one song carries the bass at a time: two basslines at once turn to mud.
    """
    if blend["type"] == "echo":
        return []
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


def build_filter_automation(blend: dict[str, Any]) -> list[dict[str, float]]:
    """High-pass sweeps for a filter transition, to be ramped between points.

    What clashes between two keys is mostly bass and melody, so the incoming song
    stays thin until the swap and the outgoing one is swept away after it.
    """
    if blend["type"] == "loop":
        return [
            {"time_offset": 0.0, "deck_a": FILTER_OPEN, "deck_b": FILTER_THIN},
            {"time_offset": round(blend["swap_time"], 3), "deck_a": FILTER_THIN / 2, "deck_b": FILTER_OPEN},
            {"time_offset": round(blend["duration"], 3), "deck_a": FILTER_GONE, "deck_b": FILTER_OPEN},
        ]
    if blend["type"] != "filter":
        return []
    swap, half = blend["swap_time"], blend["swap_length"] / 2.0
    return [
        {"time_offset": 0.0, "deck_a": FILTER_OPEN, "deck_b": FILTER_THIN},
        {"time_offset": round(swap - half, 3), "deck_a": FILTER_THIN / 2, "deck_b": FILTER_THIN},
        {"time_offset": round(swap + half, 3), "deck_a": FILTER_THIN, "deck_b": FILTER_OPEN},
        {"time_offset": round(blend["duration"], 3), "deck_a": FILTER_GONE, "deck_b": FILTER_OPEN},
    ]


def describe_vocals(blend: dict[str, Any]) -> str | None:
    """Say how the blend treats the singing, when that is known."""
    faded, shared = blend.get("faded_vocals"), blend.get("shared_vocals")
    if faded is None:
        return None
    if faded + (shared or 0.0) <= 0.5:
        return "Timed to stay clear of the singing."
    return "The singing runs to the very end, so the blend overlaps it as little as it can."


def describe_blend(blend: dict[str, Any]) -> str:
    """Explain the choice in one sentence for the listener."""
    if blend["type"] == "breakdown":
        return "The first song ends quietly, so the next one builds up underneath it."
    if blend["type"] == "loop":
        return "The first song is sung to the end, so it stays on a few bars without vocals while the next one arrives."
    if blend["type"] == "echo":
        return "The tempos don't match, so the first song stops on the beat and echoes away."
    if blend["beat_matched"]:
        start, end = blend["outgoing_bpm"], blend["incoming_bpm"]
        glide = "at the same tempo" if blend["tempo_gap"] < 0.002 else f"gliding from {start:.0f} to {end:.0f} BPM"
        lined_up = f"Beats and bars line up for {blend['beats']} beats, {glide}"
        if blend["type"] == "filter":
            return f"{lined_up}, with a filter sweep from one song to the other."
        return f"{lined_up}."
    if blend["matchable"]:
        return "The songs trade places in a short fade."
    if blend["tempo_gap"] > MAX_TEMPO_GAP:
        return "The tempos are too far apart to match cleanly, so the songs trade places in a short fade."
    return "One of the songs has no steady beat here, so they trade places in a short fade."

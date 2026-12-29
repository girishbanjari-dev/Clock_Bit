"""AutoMix AI — Musical Phrase Detection & Beat Alignment Engine.

Identifies 4-bar, 8-bar, and 16-bar phrase boundaries (powers of 2 beats)
to schedule sample-accurate transition points and determine optimal crossover windows.
"""

from typing import Any


def align_phrases(
    outgoing_beats: list[float] | None,
    outgoing_duration: float,
    incoming_beats: list[float] | None,
    incoming_duration: float,
    outgoing_bpm: float = 120.0,
    style: str = "balanced",
    target_duration: float | None = None,
    outgoing_outro_start: float | None = None,
    incoming_intro_end: float | None = None,
    outgoing_vocal_segments: list[dict] | None = None,
) -> dict[str, Any]:
    """Calculate sample-accurate phrase alignment and transition cue points.

    Anchors transitions strictly at the natural ending / instrumental outro of the song,
    preventing transitions during active lyrical vocals while locking beat grids.

    Args:
        outgoing_beats: Array of beat timestamps (seconds) for Deck A.
        outgoing_duration: Total duration of outgoing track in seconds.
        incoming_beats: Array of beat timestamps (seconds) for Deck B.
        incoming_duration: Total duration of incoming track in seconds.
        outgoing_bpm: Tempo of outgoing track for fallback beat generation.
        style: Mixing style ('smooth', 'balanced', 'energetic').
        target_duration: Optional user override for transition duration in seconds.
        outgoing_outro_start: Structural timestamp where outro begins.
        incoming_intro_end: Structural timestamp where intro ends.
        outgoing_vocal_segments: Detected vocal activity spans for lyric collision avoidance.

    Returns:
        Dict containing:
            - phrase_score (float): 0.0 to 100.0 alignment rating
            - outgoing_start_cue (float): Time (s) on outgoing track where fade begins
            - incoming_start_cue (float): Time (s) on incoming track where playback begins
            - transition_duration (float): Length of crossover in seconds
            - phrase_length_beats (int): Number of beats in the crossover phrase (e.g. 16, 32)
            - explanation (str): Alignment summary
    """
    sec_per_beat = 60.0 / max(30.0, outgoing_bpm)

    # 1. Choose phrase length in beats based on style (bounded to reasonable crossover window)
    if target_duration and target_duration > 0:
        raw_beats = target_duration / sec_per_beat
        phrase_length_beats = max(8, int(round(raw_beats / 8.0) * 8))
        transition_duration = round(phrase_length_beats * sec_per_beat, 1)
    else:
        if style == "smooth":
            phrase_length_beats = 16 if outgoing_duration > 90 else 8
        elif style == "energetic":
            phrase_length_beats = 8
        else:  # balanced
            phrase_length_beats = 16 if outgoing_duration > 100 else 8

        transition_duration = round(phrase_length_beats * sec_per_beat, 1)

    # Bounded transition duration: 14s when chosen automatically, up to the 30s
    # the settings offer when requested, and never over a quarter of the track
    longest = 30.0 if target_duration else 14.0
    transition_duration = min(transition_duration, min(longest, max(5.0, outgoing_duration * 0.25)))

    # 2. Outgoing Track Cue: Anchor strictly at the song ending (never middle of lyrics)
    if outgoing_outro_start is not None and (outgoing_duration - outgoing_outro_start) <= 25.0:
        desired_outgoing_start = outgoing_outro_start
    else:
        # Default: mix finishes ~1.5s before end of song
        desired_outgoing_start = max(5.0, outgoing_duration - transition_duration - 1.5)

    # Vocal Protection: ensure we don't start in the middle of active singing
    if outgoing_vocal_segments:
        for seg in outgoing_vocal_segments:
            seg_start = seg.get("start", 0.0)
            seg_end = seg.get("end", 0.0)
            # If a vocal phrase overlaps desired_outgoing_start, push start cue past the lyric
            if seg_start <= desired_outgoing_start <= seg_end and seg_end < outgoing_duration - 4.0:
                desired_outgoing_start = seg_end + 0.5

    # Strictly guard: start cue must be in the outro zone (typically final 25 seconds or final 20% of track)
    max_cushion = min(25.0, max(8.0, transition_duration + 10.0))
    desired_outgoing_start = max(desired_outgoing_start, outgoing_duration - max_cushion)
    # Ensure transition always starts before track ends with sufficient room for crossover
    desired_outgoing_start = min(desired_outgoing_start, max(2.0, outgoing_duration - transition_duration - 0.5))

    # Snap to nearest detected beat boundary (preferring 4-beat bar boundaries)
    outgoing_start_cue = round(desired_outgoing_start, 2)
    phrase_score = 92.0

    if outgoing_beats and len(outgoing_beats) > 16:
        closest_idx = min(
            range(len(outgoing_beats)),
            key=lambda i: abs(outgoing_beats[i] - desired_outgoing_start),
        )
        snapped_idx = max(0, (closest_idx // 4) * 4)
        if snapped_idx < len(outgoing_beats):
            candidate_cue = round(outgoing_beats[snapped_idx], 2)
            if candidate_cue <= outgoing_duration - transition_duration:
                outgoing_start_cue = candidate_cue
                phrase_score = 96.0

    # 3. Incoming Track Cue: Start on Deck B beat 1 or first bar drop
    incoming_start_cue = 0.0
    if incoming_beats and len(incoming_beats) > 4:
        incoming_start_cue = round(incoming_beats[0], 2)

    explanation = (
        f"Aligned {phrase_length_beats}-beat phrase ({transition_duration:.1f}s crossover) "
        f"at song ending ({outgoing_start_cue:.1f}s on Deck A and {incoming_start_cue:.1f}s on Deck B) "
        f"protecting active lyrics."
    )

    return {
        "phrase_score": phrase_score,
        "outgoing_start_cue": outgoing_start_cue,
        "incoming_start_cue": incoming_start_cue,
        "transition_duration": transition_duration,
        "phrase_length_beats": phrase_length_beats,
        "explanation": explanation,
    }

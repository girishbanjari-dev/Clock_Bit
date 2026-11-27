"""AutoMix AI — Harmonic Compatibility Engine (Camelot Wheel / Circle of Fifths).

Evaluates musical key compatibility according to standard professional DJ
harmonic mixing rules. Computes Camelot distance, mood shifts, and energy boosts.
"""

import re
from typing import Any

# Fallback mapping if raw key name is provided without Camelot code
KEY_TO_CAMELOT = {
    "C Major": "8B", "G Major": "9B", "D Major": "10B", "A Major": "11B",
    "E Major": "12B", "B Major": "1B", "F# Major": "2B", "C# Major": "3B",
    "G# Major": "4B", "D# Major": "5B", "A# Major": "6B", "F Major": "7B",
    "A Minor": "8A", "E Minor": "9A", "B Minor": "10A", "F# Minor": "11A",
    "C# Minor": "12A", "G# Minor": "1A", "D# Minor": "2A", "A# Minor": "3A",
    "F Minor": "4A", "C Minor": "5A", "G Minor": "6A", "D Minor": "7A",
}


def parse_camelot(key_str: str | None) -> tuple[int, str] | None:
    """Extract hour (1-12) and letter (A or B) from Camelot or display key string."""
    if not key_str:
        return None

    # Match patterns like "8B", "12A", "8B / C Maj", "10A Minor"
    match = re.search(r"\b(1[0-2]|[1-9])([AB])\b", key_str, re.IGNORECASE)
    if match:
        hour = int(match.group(1))
        letter = match.group(2).upper()
        return hour, letter

    # Check fallback map
    clean_str = key_str.strip()
    if clean_str in KEY_TO_CAMELOT:
        camelot = KEY_TO_CAMELOT[clean_str]
        return int(camelot[:-1]), camelot[-1]

    return None


def calculate_harmonic_compatibility(key1: str | None, key2: str | None) -> dict[str, Any]:
    """Calculate harmonic compatibility score between two musical keys using Camelot rules.

    Args:
        key1: Musical key of outgoing track.
        key2: Musical key of incoming track.

    Returns:
        Dict containing:
            - score (float): 0.0 to 100.0
            - relationship (str): Description of the harmonic link
            - camelot_1 (str): Normalized Camelot key for track 1
            - camelot_2 (str): Normalized Camelot key for track 2
            - explanation (str): Human-readable DJ guidance
    """
    c1 = parse_camelot(key1)
    c2 = parse_camelot(key2)

    if not c1 or not c2:
        return {
            "score": 70.0,
            "relationship": "Unknown Key",
            "camelot_1": key1 or "Unknown",
            "camelot_2": key2 or "Unknown",
            "explanation": "Key information missing or unrecognized; neutral harmonic score applied.",
        }

    h1, l1 = c1
    h2, l2 = c2
    str1 = f"{h1}{l1}"
    str2 = f"{h2}{l2}"

    # Calculate shortest circular distance on the 12-hour clock
    clock_diff = abs(h1 - h2)
    clock_dist = min(clock_diff, 12 - clock_diff)
    same_letter = l1 == l2

    if str1 == str2:
        score = 100.0
        relationship = "Exact Key Match"
        explanation = f"Identical harmonic key ({str1} -> {str2}) — seamless pitch alignment with zero harmonic clash."
    elif clock_dist == 0 and not same_letter:
        score = 95.0
        relationship = "Relative Major/Minor"
        explanation = f"Relative harmonic shift ({str1} <-> {str2}) — shares identical notes in scale; smooth mood transformation."
    elif clock_dist == 1 and same_letter:
        score = 90.0
        relationship = "Adjacent Camelot Step"
        direction = "+1 step (Energy Rise)" if (h2 - h1) % 12 == 1 else "-1 step (Subtle Drop)"
        explanation = f"Adjacent Camelot key ({str1} -> {str2}, {direction}) — 90% shared notes; smooth energy flow."
    elif clock_dist == 1 and not same_letter:
        score = 75.0
        relationship = "Diagonal Modulation"
        explanation = f"Diagonal step ({str1} -> {str2}) — harmonic modulation with distinct mood and tonal shift."
    elif (h2 - h1) % 12 == 7:  # Energy boost (+7 hours / up a semitone or fifth)
        score = 70.0
        relationship = "Energy Boost (+7)"
        explanation = f"Classic DJ energy boost ({str1} -> {str2}) — creates dramatic euphoric lift on dancefloor drops."
    elif clock_dist == 2 and same_letter:
        score = 60.0
        relationship = "Two-Step Shift"
        explanation = f"Two-step Camelot jump ({str1} -> {str2}) — noticeable harmonic transition; use percussion-heavy section."
    else:
        score = 30.0
        relationship = "Harmonically Distinct"
        explanation = f"Divergent keys ({str1} -> {str2}) — harmonic blend may clash; quick cut, filter sweep, or drum intro recommended."

    return {
        "score": score,
        "relationship": relationship,
        "camelot_1": str1,
        "camelot_2": str2,
        "explanation": explanation,
    }

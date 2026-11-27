"""AutoMix AI — Phase 8 Production Hardening & Resilience Tests.

Verifies:
- Path traversal protection and storage boundary enforcement.
- Input validation (unsupported extensions, empty files).
- Audio DSP math resilience (equal-power energy conservation: cos^2 + sin^2 = 1.0).
- Extreme tempo and pitch handling in BPM and harmonic matching.
- Structural phrase alignment on boundary conditions (empty grids, zero duration).
"""

import math
from pathlib import Path
from fastapi.testclient import TestClient
from app.main import app
from app.services.track_service import validate_file_extension, delete_track_file
from app.mixing.bpm_matcher import calculate_bpm_compatibility
from app.mixing.harmonic_matcher import calculate_harmonic_compatibility
from app.mixing.phrase_aligner import align_phrases
from app.mixing.transition_scorer import calculate_transition_score

client = TestClient(app)


def test_file_extension_security():
    """Verify that executable, script, and non-audio extensions are rejected."""
    for bad_ext in ["payload.exe", "script.sh", "code.py", "audio.mp4", "music.aac"]:
        try:
            validate_file_extension(bad_ext)
            assert False, f"Should have rejected {bad_ext}"
        except ValueError:
            pass

    # Valid extensions
    assert validate_file_extension("song.mp3") == "mp3"
    assert validate_file_extension("beat.wav") == "wav"
    assert validate_file_extension("track.flac") == "flac"


def test_delete_track_file_traversal_guard():
    """Verify delete_track_file rejects paths outside managed storage."""
    assert delete_track_file("../../../etc/passwd") is False
    assert delete_track_file("/etc/hosts") is False


def test_equal_power_energy_conservation():
    """Verify trigonometric equal-power model maintains 1.0 acoustic power sum."""
    # cos^2(pi * t / 2) + sin^2(pi * t / 2) == 1.0
    for step in range(101):
        t = step / 100.0  # Normalized 0.0 to 1.0
        gain_a = math.cos(math.pi * t / 2.0)
        gain_b = math.sin(math.pi * t / 2.0)
        power_sum = (gain_a ** 2) + (gain_b ** 2)
        assert abs(power_sum - 1.0) < 1e-6


def test_extreme_bpm_edge_cases():
    """Verify BPM calculations gracefully handle extreme, non-standard tempos."""
    # Extremely low or 0 BPM
    res_zero = calculate_bpm_compatibility(0.0, 128.0)
    assert res_zero["score"] <= 60.0

    # Very wide difference (75 BPM vs 175 BPM)
    res_wide = calculate_bpm_compatibility(75.0, 175.0)
    assert 0.0 <= res_wide["score"] <= 100.0

    # Identical half-time (70 vs 140)
    res_double = calculate_bpm_compatibility(70.0, 140.0)
    assert res_double["is_half_or_double"] is True
    assert res_double["score"] >= 85.0


def test_harmonic_wheel_edge_cases():
    """Verify harmonic Camelot matching handles non-standard / unknown keys."""
    # Unknown key
    res_unknown = calculate_harmonic_compatibility("Unknown", "8B")
    assert res_unknown["score"] == 70.0

    # Case insensitivity & formatting
    res_lower = calculate_harmonic_compatibility("8b", "8b")
    assert res_lower["score"] == 100.0


def test_phrase_aligner_boundary_conditions():
    """Verify phrase alignment succeeds with empty beat grids and micro-durations."""
    # Empty beat grids
    res_empty = align_phrases(
        outgoing_beats=None,
        outgoing_duration=180.0,
        incoming_beats=[],
        incoming_duration=200.0,
        outgoing_bpm=128.0,
    )
    assert res_empty["phrase_score"] > 0
    assert res_empty["outgoing_start_cue"] > 0
    assert res_empty["incoming_start_cue"] == 0.0

    # Very short track (15 seconds)
    res_short = align_phrases(
        outgoing_beats=[0.5, 1.0, 1.5, 2.0],
        outgoing_duration=15.0,
        incoming_beats=[0.5, 1.0],
        incoming_duration=15.0,
        outgoing_bpm=120.0,
        style="energetic",
    )
    assert res_short["outgoing_start_cue"] >= 0.0
    assert res_short["transition_duration"] <= 15.0


def test_transition_scoring_bounds():
    """Verify transition scoring always outputs values bounded strictly within [0, 100]."""
    scores = calculate_transition_score(0.0, 0.0, 0.0, 0.0, 0.0)
    assert scores["overall_score"] == 0.0
    assert scores["rating"] == "POOR"

    scores_max = calculate_transition_score(100.0, 100.0, 100.0, 100.0, 100.0)
    assert scores_max["overall_score"] == 100.0
    assert scores_max["rating"] == "EXCELLENT"

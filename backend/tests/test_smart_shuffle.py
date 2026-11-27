"""AutoMix AI — Unit Tests for Smart Shuffle & 6-Factor Musical Compatibility."""

from app.mixing.smart_shuffle import (
    score_track_pair,
    optimize_smart_shuffle,
    calculate_variety_score,
)
from app.mixing.shuffle_config import SmartShuffleSettings, ShuffleWeights


def test_score_track_pair_harmonic_match():
    track_a = {"id": 1, "bpm": 128.0, "musical_key": "8B", "key_confidence": 0.9}
    track_b = {"id": 2, "bpm": 128.0, "musical_key": "8B", "key_confidence": 0.9}

    score, reason, details = score_track_pair(track_a, track_b)
    assert score >= 90.0
    assert "Exact Key Match" in reason
    assert details["bpm_difference"] == 0.0
    assert details["harmonic_score"] >= 95.0


def test_score_track_pair_tempo_disparity():
    track_a = {"id": 1, "bpm": 120.0, "musical_key": "8B"}
    track_b = {"id": 2, "bpm": 175.0, "musical_key": "3A"}

    score, reason, details = score_track_pair(track_a, track_b)
    assert score < 70.0
    assert details["bpm_difference"] > 15.0


def test_variety_score_artist_penalty():
    cand = {"id": 2, "artist": "Daft Punk", "album": "Discovery"}
    # Very recently played Daft Punk
    penalty_score = calculate_variety_score(cand, [{"artist": "Daft Punk", "album": "Discovery"}])
    assert penalty_score <= 30.0

    # Different artist
    fresh_score = calculate_variety_score(cand, [{"artist": "Deadmau5", "album": "Random Album Title"}])
    assert fresh_score == 100.0


def test_low_key_confidence_reduces_harmonic_penalty():
    track_a = {"id": 1, "bpm": 128.0, "musical_key": "8B", "key_confidence": 0.2}
    track_b = {"id": 2, "bpm": 128.0, "musical_key": "2A", "key_confidence": 0.2}  # Key clash

    _, _, details = score_track_pair(track_a, track_b)
    # When confidence is low (0.2), harmonic score is smoothed toward neutral 70 rather than hard penalized
    assert details["harmonic_score"] >= 60.0


def test_empty_and_single_track_playlist():
    assert optimize_smart_shuffle([]) == []

    single = [{"id": 1, "bpm": 120.0, "musical_key": "8B", "title": "Lone Track"}]
    res = optimize_smart_shuffle(single)
    assert len(res) == 1
    assert res[0]["track_id"] == 1


def test_two_track_playlist():
    tracks = [
        {"id": 1, "bpm": 128.0, "musical_key": "8B", "title": "Track 1"},
        {"id": 2, "bpm": 129.0, "musical_key": "9B", "title": "Track 2"},
    ]
    res = optimize_smart_shuffle(tracks)
    assert len(res) == 2


def test_missing_metadata_graceful_fallbacks():
    # Tracks missing BPM and key
    tracks = [
        {"id": 1, "title": "No Meta 1"},
        {"id": 2, "title": "No Meta 2"},
    ]
    res = optimize_smart_shuffle(tracks)
    assert len(res) == 2
    assert res[0]["compatibility_score"] > 0


def test_recent_track_exclusion():
    candidates = [
        {"id": 1, "bpm": 124.0, "musical_key": "8B", "title": "Recent Track"},
        {"id": 2, "bpm": 124.0, "musical_key": "8B", "title": "Fresh Track"},
    ]
    # Id 1 is in recent_track_ids
    res = optimize_smart_shuffle(candidates, recent_track_ids=[1])
    assert len(res) == 1
    assert res[0]["track_id"] == 2


def test_energy_preference_modes():
    track_a = {"id": 1, "bpm": 128.0, "musical_key": "8B", "energy": 40.0}
    track_b = {"id": 2, "bpm": 128.0, "musical_key": "8B", "energy": 70.0}  # +30 energy jump

    smooth_settings = SmartShuffleSettings(energy_preference="smooth")
    energetic_settings = SmartShuffleSettings(energy_preference="energetic")

    _, _, smooth_details = score_track_pair(track_a, track_b, settings=smooth_settings)
    _, _, energetic_details = score_track_pair(track_a, track_b, settings=energetic_settings)

    # Energetic mode welcomes positive energy surges; smooth mode prefers gradual flow
    assert energetic_details["energy_score"] > smooth_details["energy_score"]

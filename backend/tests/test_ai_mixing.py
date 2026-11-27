"""AutoMix AI — Phase 6 Advanced AI Mixing Engine Tests."""

import numpy as np
from app.audio_analysis.vocal_detector import detect_vocal_activity
from app.audio_analysis.phrase_classifier import classify_structure


def test_vocal_activity_detection():
    """Verify vocal formant band detection and intro/outro instrumental scoring."""
    sr = 22050
    duration = 4.0
    t = np.linspace(0, duration, int(sr * duration))

    # Synthetic signal: 1000 Hz tone (vocal band) + low noise
    y_vocal = (0.5 * np.sin(2 * np.pi * 1000 * t)).astype(np.float32)

    res = detect_vocal_activity(y_vocal, sr, frame_length_sec=0.5)

    assert "vocal_density" in res
    assert 0.0 <= res["vocal_density"] <= 1.0
    assert "intro_vocal_prob" in res
    assert "outro_vocal_prob" in res
    assert "is_intro_instrumental" in res
    assert "is_outro_instrumental" in res
    assert isinstance(res["vocal_segments"], list)


def test_structure_and_phrase_classification():
    """Verify signal-processing-based structural segmentation into Intro, Verse, Drop, Outro."""
    sr = 22050
    duration = 30.0
    t = np.linspace(0, duration, int(sr * duration))

    # Signal with intro (quiet), drop (loud), outro (quiet)
    envelope = np.ones_like(t)
    envelope[t < 5.0] = 0.2  # Intro
    envelope[(t >= 10.0) & (t < 20.0)] = 1.0  # Drop / Peak
    envelope[t >= 25.0] = 0.2  # Outro

    y_structured = (envelope * np.sin(2 * np.pi * 220 * t)).astype(np.float32)

    res = classify_structure(y_structured, sr, bpm=128.0)

    assert "sections" in res
    assert len(res["sections"]) >= 2
    assert "intro_end" in res
    assert "outro_start" in res
    assert res["outro_start"] > res["intro_end"]

    labels = [s["label"] for s in res["sections"]]
    assert any("Intro" in l for l in labels)
    assert any("Outro" in l for l in labels)


def test_vocal_protection_toggle():
    """Verify vocal protection adjusts explanations and handling."""
    from app.mixing.vocal_matcher import calculate_vocal_compatibility

    res_on = calculate_vocal_compatibility(outgoing_vocal_density=0.8, incoming_vocal_density=0.8, vocal_protection=True)
    assert res_on["vocal_clash_risk"] == "HIGH"
    assert "disabled" not in res_on["explanation"]

    res_off = calculate_vocal_compatibility(outgoing_vocal_density=0.8, incoming_vocal_density=0.8, vocal_protection=False)
    assert "disabled" in res_off["explanation"]

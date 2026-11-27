"""AutoMix AI — Phase 5 Intelligent Transitions & Mixing Engine Tests."""

import io
import numpy as np
import soundfile as sf
from fastapi.testclient import TestClient
from app.main import app

from app.mixing.bpm_matcher import calculate_bpm_compatibility
from app.mixing.harmonic_matcher import calculate_harmonic_compatibility
from app.mixing.phrase_aligner import align_phrases
from app.mixing.energy_matcher import calculate_energy_compatibility
from app.mixing.vocal_matcher import calculate_vocal_compatibility
from app.mixing.transition_scorer import calculate_transition_score

client = TestClient(app)


def test_bpm_compatibility_logic():
    """Verify BPM calculation handles direct, half-time, and wide tempo differences."""
    # Identical BPM
    res_exact = calculate_bpm_compatibility(128.0, 128.0)
    assert res_exact["score"] == 100.0
    assert res_exact["tempo_ratio"] == 1.0

    # Minor difference (128 vs 126)
    res_minor = calculate_bpm_compatibility(128.0, 126.0)
    assert res_minor["score"] >= 90.0
    assert 0.95 <= res_minor["tempo_ratio"] <= 1.05

    # Half-time / Double-time (70 vs 140)
    res_half = calculate_bpm_compatibility(140.0, 70.0)
    assert res_half["score"] >= 90.0
    assert res_half["is_half_or_double"] is True


def test_harmonic_camelot_compatibility():
    """Verify Camelot Wheel harmonic compatibility scoring."""
    # Exact match (8B -> 8B / C Major)
    res_exact = calculate_harmonic_compatibility("8B / C Maj", "8B / C Maj")
    assert res_exact["score"] == 100.0

    # Relative Minor (8B <-> 8A / A Minor)
    res_rel = calculate_harmonic_compatibility("8B", "8A")
    assert res_rel["score"] == 95.0

    # Adjacent Step (8B -> 9B / G Major)
    res_adj = calculate_harmonic_compatibility("8B", "9B")
    assert res_adj["score"] == 90.0

    # Energy Boost (+7 hours: 8B -> 3B)
    res_boost = calculate_harmonic_compatibility("8B", "3B")
    assert res_boost["score"] == 70.0
    assert "Energy Boost" in res_boost["relationship"]

    # Incompatible keys (8B -> 2B)
    res_incomp = calculate_harmonic_compatibility("8B", "2B")
    assert res_incomp["score"] <= 60.0


def test_phrase_aligner():
    """Verify sample-accurate phrase alignment and cue point selection."""
    # 120 BPM beat grid for a 120-second track: 240 beats at 0.5s intervals
    outgoing_beats = [float(b * 0.5) for b in range(240)]
    incoming_beats = [float(b * 0.5) for b in range(240)]

    res = align_phrases(
        outgoing_beats=outgoing_beats,
        outgoing_duration=120.0,
        incoming_beats=incoming_beats,
        incoming_duration=120.0,
        outgoing_bpm=120.0,
        style="balanced",
    )
    assert res["phrase_score"] >= 90.0
    assert res["outgoing_start_cue"] > 50.0
    assert res["incoming_start_cue"] == 0.0
    assert res["transition_duration"] > 0.0

    # With structural phrase boundaries
    res_struct = align_phrases(
        outgoing_beats=outgoing_beats,
        outgoing_duration=120.0,
        incoming_beats=incoming_beats,
        incoming_duration=120.0,
        outgoing_bpm=120.0,
        style="balanced",
        outgoing_outro_start=104.0,
        incoming_intro_end=16.0,
    )
    assert res_struct["phrase_score"] >= 90.0
    assert abs(res_struct["outgoing_start_cue"] - 104.0) <= 2.0


def test_energy_and_vocal_matcher():
    """Verify energy and vocal dynamics scoring."""
    energy_res = calculate_energy_compatibility(70.0, 75.0, style="balanced")
    assert energy_res["score"] >= 90.0

    vocal_res = calculate_vocal_compatibility(0.1, 0.1, vocal_protection=True)
    assert vocal_res["score"] >= 90.0
    assert vocal_res["vocal_clash_risk"] == "LOW"


def test_transition_scoring_formula():
    """Verify the 25/20/25/15/15 weighted formula."""
    res = calculate_transition_score(
        bpm_score=100.0,
        harmonic_score=100.0,
        phrase_score=100.0,
        energy_score=100.0,
        vocal_score=100.0,
    )
    assert res["overall_score"] == 100.0
    assert res["rating"] == "EXCELLENT"

    # Moderate score
    res_mod = calculate_transition_score(
        bpm_score=80.0,
        harmonic_score=70.0,
        phrase_score=85.0,
        energy_score=90.0,
        vocal_score=80.0,
    )
    # 80*0.25 (20) + 70*0.20 (14) + 85*0.25 (21.25) + 90*0.15 (13.5) + 80*0.15 (12) = 80.75 -> 80.8
    assert 80.0 <= res_mod["overall_score"] <= 82.0
    assert res_mod["rating"] == "GREAT"


import time
import uuid

def test_transition_api_flow():
    """Verify the complete /api/transitions/plan and /api/transitions/history workflow."""
    # 1. Create two test audio tracks with unique contents
    sr = 22050
    duration = 2.0
    t = np.linspace(0, duration, int(sr * duration))
    uid = uuid.uuid4().hex[:6]

    # Track A
    noise_a = np.random.uniform(-0.01, 0.01, len(t))
    y_a = (0.5 * np.sin(2 * np.pi * 440 * t) + noise_a).astype(np.float32)
    buf_a = io.BytesIO()
    sf.write(buf_a, y_a, sr, format="WAV")
    buf_a.seek(0)
    res_a = client.post(
        "/api/tracks/import",
        files={"file": (f"synth_a_{uid}.wav", buf_a, "audio/wav")},
    )
    assert res_a.status_code == 201
    track_a_id = res_a.json()["track"]["id"]

    # Track B
    noise_b = np.random.uniform(-0.01, 0.01, len(t))
    y_b = (0.5 * np.sin(2 * np.pi * 550 * t) + noise_b).astype(np.float32)
    buf_b = io.BytesIO()
    sf.write(buf_b, y_b, sr, format="WAV")
    buf_b.seek(0)
    res_b = client.post(
        "/api/tracks/import",
        files={"file": (f"synth_b_{uid}.wav", buf_b, "audio/wav")},
    )
    assert res_b.status_code == 201
    track_b_id = res_b.json()["track"]["id"]

    try:
        # 2. Request Transition Plan
        plan_res = client.post(
            "/api/transitions/plan",
            json={
                "from_track_id": track_a_id,
                "to_track_id": track_b_id,
                "style": "balanced",
                "bass_management": True,
                "vocal_protection": True,
            },
        )
        assert plan_res.status_code == 200
        plan = plan_res.json()
        assert plan["from_track_id"] == track_a_id
        assert plan["to_track_id"] == track_b_id
        assert 0.0 <= plan["overall_score"] <= 100.0
        assert "scores" in plan
        assert len(plan["eq_automation"]) >= 2
        assert len(plan["recommendations"]) >= 1

        # 3. Request Recommendations
        rec_res = client.get(f"/api/transitions/recommendations/{track_a_id}")
        assert rec_res.status_code == 200
        assert isinstance(rec_res.json(), list)

        # 4. Record Transition History
        hist_res = client.post(
            "/api/transitions/history",
            json={
                "from_track_id": track_a_id,
                "to_track_id": track_b_id,
                "transition_score": plan["overall_score"],
                "transition_duration": plan["duration"],
                "transition_type": plan["transition_type"],
                "user_rating": 5,
            },
        )
        assert hist_res.status_code == 201
        assert hist_res.json()["user_rating"] == 5

        # 5. Get History List
        get_hist = client.get("/api/transitions/history")
        assert get_hist.status_code == 200
        assert len(get_hist.json()) >= 1
    finally:
        client.delete(f"/api/tracks/{track_a_id}")
        client.delete(f"/api/tracks/{track_b_id}")

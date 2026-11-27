"""Tests for the Phase 3 Audio Intelligence Analysis Engine."""

import io
import numpy as np
import soundfile as sf
from fastapi.testclient import TestClient
from app.main import app
from app.audio_analysis.bpm_detector import detect_bpm
from app.audio_analysis.beat_detector import detect_beats
from app.audio_analysis.key_detector import detect_key
from app.audio_analysis.energy_analyzer import analyze_energy
from app.audio_analysis.waveform_generator import generate_waveform_peaks

client = TestClient(app)


def test_dsp_analysis_functions():
    """Verify individual audio processing algorithms work on synthetic audio."""
    sr = 22050
    duration = 4.0
    t = np.linspace(0, duration, int(sr * duration))

    # Generate synthetic 120 BPM rhythmic pulses (pulse every 0.5s)
    y = np.sin(2 * np.pi * 440 * t)
    pulse = np.zeros_like(t)
    pulse_indices = (np.arange(0, duration, 0.5) * sr).astype(int)
    for idx in pulse_indices:
        if idx < len(pulse):
            pulse[idx : min(len(pulse), idx + 200)] = 1.0
    y_rhythmic = y * pulse

    # 1. BPM Detector
    bpm = detect_bpm(y_rhythmic, sr)
    assert 60.0 <= bpm <= 200.0

    # 2. Beat Detector
    beats = detect_beats(y_rhythmic, sr)
    assert "beat_positions" in beats
    assert "regularity" in beats
    assert beats["regularity"] >= 0.0

    # 3. Key Detector
    key_res = detect_key(y, sr)
    assert "musical_key" in key_res
    assert "camelot_key" in key_res
    assert 0.0 <= key_res["confidence"] <= 1.0

    # 4. Energy Analyzer
    energy_res = analyze_energy(y, sr)
    assert "energy" in energy_res
    assert 0.0 <= energy_res["energy"] <= 100.0

    # 5. Waveform Peaks
    peaks = generate_waveform_peaks(y, num_peaks=100)
    assert len(peaks) == 100
    assert all(0.0 <= p <= 1.0 for p in peaks)


def test_analysis_and_waveform_api():
    """Verify /analyze and /waveform API endpoints end-to-end."""
    sr = 22050
    duration = 2.0
    noise = np.random.uniform(-0.001, 0.001, int(sr * duration))
    y = (np.sin(2 * np.pi * 440 * np.linspace(0, duration, int(sr * duration))) + noise).astype(np.float32)
    buffer = io.BytesIO()
    sf.write(buffer, y, sr, format="WAV")
    buffer.seek(0)

    # Import track
    res = client.post(
        "/api/tracks/import",
        files={"file": ("synth_lead_test.wav", buffer, "audio/wav")},
    )
    assert res.status_code == 201
    track_id = res.json()["track"]["id"]

    try:
        # Request waveform
        wave_res = client.get(f"/api/tracks/{track_id}/waveform")
        assert wave_res.status_code == 200
        wave_data = wave_res.json()
        assert wave_data["track_id"] == track_id
        assert len(wave_data["peaks"]) == 200

        # Queue analysis
        analyze_res = client.post(f"/api/tracks/{track_id}/analyze")
        assert analyze_res.status_code == 202

    finally:
        # Clean up
        client.delete(f"/api/tracks/{track_id}")

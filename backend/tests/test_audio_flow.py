"""Test full end-to-end audio import, metadata extraction, and streaming."""

import io
import numpy as np
import soundfile as sf
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_audio_import_and_stream_flow():
    """Verify that importing an audio file extracts duration and serves it via /stream."""
    sample_rate = 44100
    noise = np.random.uniform(-0.001, 0.001, sample_rate * 3)
    audio_data = (np.sin(2 * np.pi * 440 * np.linspace(0, 3, sample_rate * 3)) + noise).astype(np.float32)
    buffer = io.BytesIO()
    sf.write(buffer, audio_data, sample_rate, format="WAV")
    buffer.seek(0)

    # 1. Import
    res = client.post(
        "/api/tracks/import",
        files={"file": ("electronic_synth_riff.wav", buffer, "audio/wav")},
    )
    assert res.status_code == 201
    track = res.json()["track"]
    assert track["title"] == "Electronic Synth Riff"
    assert track["format"] == "wav"
    assert track["duration"] == 3.0  # Exactly 3.0 seconds!
    track_id = track["id"]

    # 2. Stream
    stream_res = client.get(f"/api/tracks/{track_id}/stream")
    assert stream_res.status_code == 200
    assert len(stream_res.content) > 100000

    # 3. Clean up
    del_res = client.delete(f"/api/tracks/{track_id}")
    assert del_res.status_code == 200

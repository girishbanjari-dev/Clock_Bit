"""Test track endpoints."""

import io
import os
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_import_and_list_tracks():
    """Test importing an audio file and verifying it in the library."""
    # Simulate a small MP3 file payload with unique content
    dummy_audio = io.BytesIO(b"ID3\x04\x00\x00\x00\x00\x00\x00" + os.urandom(32) + b"\x00" * 2000)
    files = {"file": ("test_beat_intro.mp3", dummy_audio, "audio/mpeg")}

    # Import
    res = client.post("/api/tracks/import", files=files)
    assert res.status_code == 201
    data = res.json()
    assert "track" in data
    track = data["track"]
    assert track["format"] == "mp3"
    assert track["analysis_status"] == "pending"
    track_id = track["id"]

    # List
    list_res = client.get("/api/tracks")
    assert list_res.status_code == 200
    tracks = list_res.json()["tracks"]
    assert any(t["id"] == track_id for t in tracks)

    # Stream
    stream_res = client.get(f"/api/tracks/{track_id}/stream")
    assert stream_res.status_code in (200, 206)
    assert stream_res.headers["content-type"] == "audio/mpeg"

    # Duplicate check — importing same content should return 409 Conflict
    dummy_audio.seek(0)
    dup_res = client.post("/api/tracks/import", files={"file": ("test_beat_intro.mp3", dummy_audio, "audio/mpeg")})
    assert dup_res.status_code == 409

    # Delete
    del_res = client.delete(f"/api/tracks/{track_id}")
    assert del_res.status_code == 200

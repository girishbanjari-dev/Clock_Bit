"""Key detection on known chords, and playlists through their whole life."""

import uuid

import numpy as np
import pytest
from fastapi.testclient import TestClient

from app.audio_analysis.key_detector import CAMELOT_MAP, PITCH_CLASSES, detect_key
from app.database.connection import SessionLocal
from app.database.models import AnalysisStatus, Track, TrackAnalysis
from app.main import app

client = TestClient(app)
SR = 22050


def progression(root: int, minor: bool) -> np.ndarray:
    """I-IV-V-I or i-iv-V-i, with a bass note and soft overtones."""
    third = 3 if minor else 4
    chords = [(0, third, 7), (5, 5 + third, 12), (7, 11, 14), (0, third, 7)] * 2
    t = np.arange(int(SR * 1.2)) / SR
    parts = []
    for chord in chords:
        notes = [48 + root + chord[0] - 12, *(60 + root + n for n in chord)]
        parts.append(
            sum(np.sin(2 * np.pi * 440 * 2 ** ((n - 69) / 12) * h * t) / h**2 for n in notes for h in (1, 2, 3))
        )
    return (np.concatenate(parts) * 0.1).astype(np.float32)


@pytest.mark.parametrize("minor", [False, True])
def test_keys_are_recognised_in_every_pitch(minor):
    right = 0
    for root, name in enumerate(PITCH_CLASSES):
        expected = f"{name} {'Minor' if minor else 'Major'}"
        result = detect_key(progression(root, minor), SR)
        assert result["camelot_key"] == CAMELOT_MAP[result["musical_key"]]
        right += result["musical_key"] == expected
    assert right >= 11


@pytest.fixture
def songs():
    uid = uuid.uuid4().hex
    with SessionLocal() as db:
        tracks = [
            Track(
                title=f"{uid} {i}", file_path=f"{uid}{i}.mp3", format="mp3", file_size=1, file_hash=f"{uid}{i}",
                analysis=TrackAnalysis(bpm=100.0 + i, analysis_status=AnalysisStatus.COMPLETED),
            )
            for i in range(3)
        ]
        db.add_all(tracks)
        db.commit()
        ids = [t.id for t in tracks]
    yield ids
    for track_id in ids:
        client.delete(f"/api/tracks/{track_id}")


@pytest.fixture
def playlist():
    playlist_id = client.post("/api/playlists", json={"name": "Mine"}).json()["id"]
    yield playlist_id
    client.delete(f"/api/playlists/{playlist_id}")


def contents(playlist_id: int) -> list[int]:
    return [entry["track_id"] for entry in client.get(f"/api/playlists/{playlist_id}").json()["tracks"]]


def test_songs_keep_their_order_when_one_is_removed(songs, playlist):
    for track_id in songs:
        assert client.post(f"/api/playlists/{playlist}/tracks", json={"track_id": track_id}).status_code in (200, 201)
    assert contents(playlist) == songs
    assert client.get(f"/api/playlists/{playlist}").json()["tracks"][1]["track"]["bpm"] == 101.0

    client.delete(f"/api/playlists/{playlist}/tracks/{songs[1]}")
    assert contents(playlist) == [songs[0], songs[2]]
    client.post(f"/api/playlists/{playlist}/tracks", json={"track_id": songs[1]})
    assert contents(playlist) == [songs[0], songs[2], songs[1]]


def test_a_song_is_added_once(songs, playlist):
    url = f"/api/playlists/{playlist}/tracks"
    client.post(url, json={"track_id": songs[0]})
    assert client.post(url, json={"track_id": songs[0]}).status_code == 409
    assert client.post(url, json={"track_id": 10**9}).status_code == 404
    assert client.post("/api/playlists/1000000/tracks", json={"track_id": songs[0]}).status_code == 404
    assert contents(playlist) == [songs[0]]


def test_deleting_a_song_or_a_playlist_leaves_the_other(songs):
    playlist_id = client.post("/api/playlists", json={"name": "Short-lived"}).json()["id"]
    for track_id in songs[:2]:
        client.post(f"/api/playlists/{playlist_id}/tracks", json={"track_id": track_id})
    client.delete(f"/api/tracks/{songs[0]}")
    assert contents(playlist_id) == [songs[1]]
    client.delete(f"/api/playlists/{playlist_id}")
    assert client.get(f"/api/playlists/{playlist_id}").status_code == 404
    assert client.get(f"/api/tracks/{songs[1]}").status_code == 200

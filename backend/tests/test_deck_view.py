"""What the DJ decks draw, and rating transitions."""

import base64
import uuid

import numpy as np
import pytest
import soundfile as sf
from fastapi.testclient import TestClient

from app.api.routes.analysis import _beat_grids
from app.audio_analysis.deck_waveform import build_deck_waveform
from app.config import settings
from app.main import app
from app.services import analysis_queue

client = TestClient(app)
SR = 22050


def levels(waveform: dict, band: str) -> np.ndarray:
    return np.frombuffer(base64.b64decode(waveform[band]), dtype=np.uint8)


def test_bands_show_where_each_sound_is():
    t = np.arange(SR * 2) / SR
    silence = np.zeros(SR * 2)
    bass, treble = np.sin(2 * np.pi * 60 * t), np.sin(2 * np.pi * 6000 * t)
    waveform = build_deck_waveform(np.concatenate([bass, silence, treble]), SR)
    low, high = levels(waveform, "low"), levels(waveform, "high")
    assert len(low) == pytest.approx(300, abs=1)
    assert low[20:90].min() > 200 and low[230:280].max() < 20
    assert high[220:280].min() > 200 and high[20:90].max() < 20
    assert max(levels(waveform, b)[120:180].max() for b in ("low", "mid", "high")) < 20


@pytest.mark.parametrize("length", [0, 5])
def test_tiny_files_do_not_fail(length):
    assert len(levels(build_deck_waveform(np.zeros(length), SR), "low")) <= 1


def test_beats_come_from_one_grid_only_when_the_tempo_holds():
    def profile(head_bpm, tail_bpm, steady=True):
        return {
            "duration": 200.0,
            "head": {"bpm": head_bpm, "downbeat": 0.5, "steady": steady},
            "tail": {"bpm": tail_bpm, "downbeat": 150.0, "steady": True},
        }

    (grid,) = _beat_grids(profile(120.0, 120.0))
    assert (grid.start, grid.end) == (0.0, 200.0)
    head, tail = _beat_grids(profile(120.0, 121.0))
    assert head.end < tail.start
    assert len(_beat_grids(profile(120.0, 120.0, steady=False))) == 1


@pytest.fixture
def song(tmp_path):
    rng = np.random.default_rng(5)
    t = np.arange(SR * 30) / SR
    y = 0.3 * rng.standard_normal(len(t)) * np.exp(-(t % 0.5) * 40) + 0.1 * np.sin(2 * np.pi * 220 * t)
    path = tmp_path / f"{uuid.uuid4().hex}.wav"
    sf.write(path, y, SR)
    files = {"file": (path.name, path.read_bytes(), "audio/wav")}
    track_id = client.post("/api/tracks/import", files=files).json()["track"]["id"]
    analysis_queue.wait_until_idle()
    yield track_id
    client.delete(f"/api/tracks/{track_id}")


def test_deck_view(song):
    body = client.get(f"/api/tracks/{song}/deck").json()
    assert len(levels(body, "low")) == pytest.approx(30 * body["points_per_second"], abs=1)
    assert body["grids"][0]["bpm"] == pytest.approx(120.0, abs=0.5)
    assert body["sections"][0]["start"] == 0.0

    cached = settings.waveform_path_resolved / f"{song}.deck.json"
    assert cached.exists()
    cached.unlink()
    assert client.get(f"/api/tracks/{song}/deck").json() == body
    client.delete(f"/api/tracks/{song}")
    assert not cached.exists()
    assert client.get(f"/api/tracks/{song}/deck").status_code == 404


def test_transitions_can_be_rated(song):
    item = client.post("/api/transitions/history", json={"from_track_id": song, "to_track_id": song}).json()
    url = f"/api/transitions/history/{item['id']}"
    assert client.patch(url, json={"user_rating": 5}).json()["user_rating"] == 5
    listed = client.get("/api/transitions/history").json()
    assert next(h for h in listed if h["id"] == item["id"])["user_rating"] == 5
    assert client.patch(url, json={"user_rating": None}).json()["user_rating"] is None
    assert client.patch(url, json={"user_rating": 9}).status_code == 422
    assert client.patch("/api/transitions/history/999999", json={"user_rating": 1}).status_code == 404

"""Regression tests for bugs that previously shipped unnoticed."""

import uuid

import pytest
import requests
from fastapi.testclient import TestClient

from app.config import settings
from app.database.connection import SessionLocal, recover_interrupted_analyses
from app.database.models import AnalysisStatus, Track, TrackAnalysis, TrackLyric
from app.main import app
from app.mixing.phrase_aligner import align_phrases
from app.services import lyrics_service

client = TestClient(app)


@pytest.fixture
def make_track():
    """Insert tracks directly (no audio file needed) and clean them up."""
    created: list[int] = []

    def _make(title="Song", bpm=120.0, key="8B / C Maj", status=AnalysisStatus.COMPLETED, duration=200.0):
        uid = uuid.uuid4().hex
        with SessionLocal() as db:
            track = Track(
                title=title,
                artist="Artist",
                file_path=str(settings.music_storage_resolved / f"{uid}.mp3"),
                duration=duration,
                format="mp3",
                file_size=1,
                file_hash=uid,
            )
            track.analysis = TrackAnalysis(
                bpm=bpm, musical_key=key, key_confidence=0.9, energy=60.0, analysis_status=status
            )
            db.add(track)
            db.commit()
            created.append(track.id)
            return track.id

    yield _make
    for track_id in created:
        client.delete(f"/api/tracks/{track_id}")


class FakeResponse:
    def __init__(self, status_code, payload):
        self.status_code = status_code
        self._payload = payload

    def json(self):
        return self._payload


def test_suite_never_touches_the_real_library(isolated_storage):
    assert settings.music_storage_resolved.is_relative_to(isolated_storage.resolve())
    assert "automix.db" not in settings.DATABASE_URL


def test_recommendations_rank_analyzed_tracks(make_track):
    current = make_track(bpm=120)
    far = make_track("Far", bpm=165, key="2A")
    near = make_track("Near", bpm=121)
    pending = make_track("Pending", status=AnalysisStatus.PENDING)

    recs = client.get(f"/api/transitions/recommendations/{current}", params={"limit": 100}).json()
    ids = [r["track_id"] for r in recs]
    assert ids.index(near) < ids.index(far)
    assert pending not in ids


def test_smart_shuffle_endpoint_orders_every_track(make_track):
    current, a, b = make_track(), make_track(bpm=122), make_track(bpm=150)
    res = client.post(
        "/api/transitions/smart-shuffle", json={"current_track_id": current, "track_ids": [a, b]}
    )
    assert res.status_code == 200
    ordered = res.json()["ordered_tracks"]
    assert {t["track_id"] for t in ordered} == {a, b}
    assert {t["bpm"] for t in ordered} == {122, 150}


def test_playlist_reports_count_analysis_and_rejects_duplicates(make_track):
    track_id = make_track(bpm=128)
    playlist_id = client.post("/api/playlists", json={"name": "P"}).json()["id"]
    try:
        url = f"/api/playlists/{playlist_id}/tracks"
        added = client.post(url, json={"track_id": track_id})
        assert added.status_code == 201
        assert added.json()["track"]["bpm"] == 128
        assert client.post(url, json={"track_id": track_id}).status_code == 409

        listed = client.get("/api/playlists").json()["playlists"]
        assert next(p for p in listed if p["id"] == playlist_id)["track_count"] == 1
        detail = client.get(f"/api/playlists/{playlist_id}").json()
        assert detail["tracks"][0]["track"]["bpm"] == 128
    finally:
        client.delete(f"/api/playlists/{playlist_id}")


def test_deleting_a_track_removes_its_caches(make_track):
    track_id = make_track()
    cache = settings.waveform_path_resolved / f"{track_id}.json"
    cache.parent.mkdir(parents=True, exist_ok=True)
    cache.write_text("{}")
    client.delete(f"/api/tracks/{track_id}")
    assert not cache.exists()


def test_interrupted_analysis_can_be_retried(make_track):
    track_id = make_track(status=AnalysisStatus.PROCESSING)
    recover_interrupted_analyses()
    assert client.get(f"/api/tracks/{track_id}").json()["analysis_status"] == "failed"


def test_lyrics_offline_is_not_cached_as_missing(make_track, monkeypatch):
    track_id = make_track()

    def offline(*args, **kwargs):
        raise requests.ConnectionError("offline")

    monkeypatch.setattr(lyrics_service.requests, "get", offline)
    body = client.get(f"/api/lyrics/track/{track_id}").json()
    assert body["fetch_status"] == "error"
    with SessionLocal() as db:
        assert db.query(TrackLyric).filter(TrackLyric.track_id == track_id).count() == 0


def test_lyrics_search_ignores_recordings_of_another_length(make_track, monkeypatch):
    track_id = make_track(duration=200.0)
    results = [
        {"id": 1, "duration": 320, "syncedLyrics": "[00:01.00] wrong", "hasWordSync": True},
        {"id": 2, "duration": 201, "syncedLyrics": "[00:01.00] right"},
    ]
    monkeypatch.setattr(
        lyrics_service.requests,
        "get",
        lambda url, **kw: FakeResponse(200, results) if url.endswith("/search") else FakeResponse(404, {}),
    )
    body = client.get(f"/api/lyrics/track/{track_id}").json()
    assert [line["text"] for line in body["lines"]] == ["right"]


def test_manual_lyrics_replace_a_cached_miss_and_survive_refresh(make_track, monkeypatch):
    track_id = make_track()
    monkeypatch.setattr(
        lyrics_service.requests,
        "get",
        lambda url, **kw: FakeResponse(200, []) if url.endswith("/search") else FakeResponse(404, {}),
    )
    url = f"/api/lyrics/track/{track_id}"
    assert client.get(url).json()["fetch_status"] == "not_found"

    client.post("/api/lyrics/save", json={"track_id": track_id, "synced_lyrics": "[00:02.00] mine"})
    for params in ({}, {"force_refresh": True}):
        body = client.get(url, params=params).json()
        assert body["fetch_status"] == "success"
        assert body["has_synced"] is True
        assert body["lines"][0]["text"] == "mine"


def test_requested_transition_duration_is_honoured():
    plan = align_phrases([], 240.0, [], 240.0, outgoing_bpm=120.0, target_duration=24.0)
    assert plan["transition_duration"] == 24.0
    assert plan["outgoing_start_cue"] + 24.0 <= 240.0


def test_vocal_guard_ducks_overlapping_singers(make_track):
    a, b = make_track(), make_track()
    with SessionLocal() as db:
        for track_id in (a, b):
            analysis = db.query(TrackAnalysis).filter(TrackAnalysis.track_id == track_id).one()
            analysis.vocal_activity = '{"outro_vocal_prob": 0.9, "intro_vocal_prob": 0.9}'
        db.commit()

    def opening_mid(guard):
        plan = client.post(
            "/api/transitions/plan",
            json={"from_track_id": a, "to_track_id": b, "vocal_protection": guard},
        ).json()
        return plan["eq_automation"][0]["deck_b"]["mid"]

    assert opening_mid(True) < opening_mid(False)


def test_deleting_a_song_while_its_lyrics_load(make_track, monkeypatch):
    track_id = make_track()

    def delete_then_answer(url, **kwargs):
        client.delete(f"/api/tracks/{track_id}")
        return FakeResponse(200, {"id": 1, "syncedLyrics": "[00:01.00] hi"})

    monkeypatch.setattr(lyrics_service.requests, "get", delete_then_answer)
    assert client.get(f"/api/lyrics/track/{track_id}").status_code == 200

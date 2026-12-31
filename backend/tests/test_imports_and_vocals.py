"""Analysis queue, imports, storage safety, and mixing around the singing."""

import threading
import time
import uuid

import numpy as np
import pytest
import soundfile as sf
from fastapi.testclient import TestClient

from app.config import settings
from app.database.connection import SessionLocal, recover_interrupted_analyses
from app.database.models import AnalysisStatus, Track, TrackAnalysis, TrackLyric
from app.main import app
from app.mixing.automix import plan_blend
from app.services import analysis_queue
from app.services.track_service import is_inside_music_storage
from app.services.vocal_timing import get_sung_spans, spans_from_lines

client = TestClient(app)


def wav_bytes(tmp_path, seconds=1.0) -> bytes:
    path = tmp_path / f"{uuid.uuid4().hex}.wav"
    sf.write(path, np.random.default_rng().uniform(-0.1, 0.1, int(22050 * seconds)), 22050)
    return path.read_bytes()


def upload(data: bytes, name="song.wav"):
    return client.post("/api/tracks/import", files={"file": (name, data, "audio/wav")})


@pytest.fixture
def cleanup():
    ids: list[int] = []
    yield ids
    analysis_queue.wait_until_idle()
    for track_id in ids:
        client.delete(f"/api/tracks/{track_id}")


def profile(bpm=120.0, duration=200.0, steady=True) -> dict:
    return {
        "duration": duration,
        "audible_start": 0.0,
        "music_end": duration - 6.0,
        "strong_end": duration - 7.0,
        "opening_db": -3.0,
        "bpm": bpm,
        "head": {"bpm": bpm, "downbeat": 0.0, "steady": steady},
        "tail": {"bpm": bpm, "downbeat": duration - 60.0, "steady": steady},
    }


def test_songs_are_analyzed_one_at_a_time_without_blocking_requests(tmp_path, monkeypatch, cleanup):
    running = most = 0
    counter = threading.Lock()
    release = threading.Event()

    def slow_analysis(file_path, track_id, source):
        nonlocal running, most
        with counter:
            running += 1
            most = max(most, running)
        release.wait(10)
        with counter:
            running -= 1
        raise RuntimeError("stop here")

    monkeypatch.setattr(analysis_queue, "analyze_track_audio", slow_analysis)
    try:
        for _ in range(6):
            res = upload(wav_bytes(tmp_path))
            assert res.status_code == 201
            cleanup.append(res.json()["track"]["id"])
        started = time.perf_counter()
        assert client.get("/api/tracks").status_code == 200
        assert time.perf_counter() - started < 2
    finally:
        release.set()
    analysis_queue.wait_until_idle()
    assert most == 1
    assert client.get(f"/api/tracks/{cleanup[-1]}").json()["analysis_status"] == "failed"


def test_imported_song_ends_up_analyzed(tmp_path, cleanup):
    track_id = upload(wav_bytes(tmp_path, seconds=3.0)).json()["track"]["id"]
    cleanup.append(track_id)
    analysis_queue.wait_until_idle()
    assert client.get(f"/api/tracks/{track_id}").json()["analysis_status"] == "completed"


def test_same_file_uploaded_twice_at_once_is_kept_once(tmp_path, cleanup):
    data = wav_bytes(tmp_path)
    results = []
    threads = [threading.Thread(target=lambda: results.append(upload(data))) for _ in range(4)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    cleanup += [r.json()["track"]["id"] for r in results if r.status_code == 201]
    assert sorted(r.status_code for r in results) == [201, 409, 409, 409]
    assert not list(settings.music_storage_resolved.glob("*.part"))


def test_deleting_a_song_mid_analysis_leaves_nothing_behind(tmp_path, monkeypatch):
    started, release = threading.Event(), threading.Event()
    real = analysis_queue.analyze_track_audio

    def analysis(file_path, track_id, source):
        result = real(file_path, track_id, source)
        started.set()
        release.wait(10)
        return result

    monkeypatch.setattr(analysis_queue, "analyze_track_audio", analysis)
    track_id = upload(wav_bytes(tmp_path)).json()["track"]["id"]
    assert started.wait(60)
    client.delete(f"/api/tracks/{track_id}")
    release.set()
    analysis_queue.wait_until_idle()
    for folder in (settings.waveform_path_resolved, settings.analysis_path_resolved):
        assert not list(folder.glob(f"{track_id}.*"))


def test_waiting_songs_resume_after_a_restart():
    ids = {}
    with SessionLocal() as db:
        for status in (AnalysisStatus.PENDING, AnalysisStatus.PROCESSING):
            uid = uuid.uuid4().hex
            track = Track(title=uid, file_path=uid, format="wav", file_size=1, file_hash=uid)
            track.analysis = TrackAnalysis(analysis_status=status)
            db.add(track)
            db.commit()
            ids[status] = track.id
    try:
        waiting = recover_interrupted_analyses()
        assert ids[AnalysisStatus.PENDING] in waiting
        assert ids[AnalysisStatus.PROCESSING] not in waiting
    finally:
        for track_id in ids.values():
            client.delete(f"/api/tracks/{track_id}")


def test_folders_next_to_the_music_folder_are_outside_it():
    music = settings.music_storage_resolved
    assert is_inside_music_storage(music / "a.flac")
    assert not is_inside_music_storage(music.with_name(music.name + "-private") / "a.flac")
    assert not is_inside_music_storage(music / ".." / "secret.flac")


def test_sung_spans_follow_the_lines_and_pauses():
    lines = [
        {"time": 10.0, "text": "one two three four", "words": []},
        {"time": 30.0, "text": "long " * 40, "words": []},
        {"time": 32.0, "text": "", "words": []},
        {"time": 50.0, "text": "held", "words": [{"time": 50.0, "text": "he"}, {"time": 55.0, "text": "ld"}]},
    ]
    assert spans_from_lines(lines) == [(10.0, pytest.approx(11.8)), (30.0, 32.0), (50.0, 56.0)]


def test_lyrics_of_another_version_are_ignored():
    uid = uuid.uuid4().hex
    with SessionLocal() as db:
        track = Track(title=uid, file_path=uid, format="wav", file_size=1, file_hash=uid, duration=200.0)
        track.lyrics = TrackLyric(synced_lyrics="[00:10.00] hello there", duration=209.0)
        db.add(track)
        db.commit()
        assert get_sung_spans(track) is None
        track.lyrics.duration = 201.0
        db.commit()
        assert get_sung_spans(track)[0][0] == 10.0
        track_id = track.id
    client.delete(f"/api/tracks/{track_id}")


@pytest.mark.parametrize("steady", [True, False])
def test_mix_waits_for_the_last_line(steady):
    out, into = profile(steady=steady), profile(steady=steady)
    unaware = plan_blend(out, into, 95.0)
    singing = [(150.0, 190.0)]
    aware = plan_blend(out, into, 95.0, outgoing_vocals=singing, incoming_vocals=[(20.0, 60.0)])
    assert unaware["faded_vocals"] is None
    assert aware["faded_vocals"] <= 0.75
    assert aware["outgoing_start_cue"] >= unaware["outgoing_start_cue"]
    assert aware["outgoing_start_cue"] + aware["duration"] <= out["duration"]


def test_two_singers_do_not_overlap_when_it_can_be_avoided():
    vocals = [(100.0, 185.0)]
    long = plan_blend(profile(), profile(), 95.0, outgoing_vocals=[(100.0, 120.0)], incoming_vocals=[(0.0, 60.0)])
    short = plan_blend(profile(), profile(), 95.0, outgoing_vocals=vocals, incoming_vocals=[(0.0, 60.0)])
    assert long["shared_vocals"] == 0 and long["beats"] == 32
    assert short["shared_vocals"] <= 0.75 and short["beats"] < 32


def test_requested_length_wins_over_the_vocals():
    blend = plan_blend(profile(), profile(), 95.0, target_duration=16.0, outgoing_vocals=[(150.0, 194.0)])
    assert blend["duration"] == pytest.approx(16.0)

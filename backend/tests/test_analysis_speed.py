"""Analysis: steps side by side, and the songs that are needed soon first."""

import threading

import librosa
import numpy as np
import pytest
import soundfile as sf
from fastapi.testclient import TestClient

from app.audio_analysis.analyzer import analyze_track_audio
from app.audio_analysis.beat_detector import detect_beats
from app.audio_analysis.energy_analyzer import analyze_energy
from app.audio_analysis.key_detector import detect_key
from app.audio_analysis.loudness import measure_loudness
from app.audio_analysis.mix_profile import build_mix_profile, ensure_mix_profile, load_mix_profile
from app.audio_analysis.phrase_classifier import classify_structure
from app.audio_analysis.vocal_detector import detect_vocal_activity
from app.main import app
from app.services import analysis_queue

client = TestClient(app)
SR = 22050


@pytest.fixture
def song(tmp_path):
    t = np.arange(SR * 40) / SR
    kick = np.sin(2 * np.pi * 55 * t) * np.exp(-((t % 0.5) * 18))
    left = 0.6 * kick + 0.1 * np.sin(2 * np.pi * 220 * t)
    right = 0.6 * kick + 0.1 * np.sin(2 * np.pi * 330 * t)
    path = tmp_path / "song.wav"
    sf.write(path, np.stack([left, right], axis=1), SR)
    return path


def test_steps_side_by_side_give_what_they_give_one_by_one(song):
    result = analyze_track_audio(song, 987001)
    y, sr = librosa.load(str(song), sr=SR, mono=False)
    mono = y.mean(axis=0)
    onsets = librosa.onset.onset_strength(y=mono, sr=sr)
    base, vocals = build_mix_profile(mono, sr), detect_vocal_activity(y, sr)
    expected = {
        **base,
        "loudness": measure_loudness(song),
        "energy": analyze_energy(mono, sr),
        "vocal_activity": vocals,
        "structure": classify_structure(mono, sr, base["tail"]["bpm"], base["tail"]["downbeat"], vocals["vocal_segments"]),
    }
    profile = load_mix_profile(987001, song)
    assert {key: profile[key] for key in expected} == expected
    assert result["beat_positions"] == detect_beats(mono, sr, onsets)["beat_positions"]
    assert result["musical_key"] == detect_key(mono, sr)["display_key"]
    # The upgrade of older songs takes the other way in
    rebuilt = ensure_mix_profile(987002, song)
    assert {key: rebuilt[key] for key in expected} == expected


def test_a_damaged_file_fails_without_leaving_work_behind(tmp_path):
    broken = tmp_path / "broken.wav"
    broken.write_bytes(b"not music")
    before = threading.active_count()
    with pytest.raises(Exception):
        analyze_track_audio(broken, 987003)
    assert threading.active_count() <= before


@pytest.fixture
def slow_queue(monkeypatch):
    """A queue whose songs take until they are let go, and the order they ran in."""
    order, go, begun = [], threading.Semaphore(0), threading.Event()

    def analyze(track_id):
        order.append(track_id)
        begun.set()
        go.acquire(timeout=20)

    monkeypatch.setattr(analysis_queue, "analyze_track", analyze)
    yield order, go, begun
    for _ in range(50):
        go.release()
    analysis_queue.wait_until_idle()


def test_songs_that_are_needed_soon_go_first(slow_queue):
    order, go, begun = slow_queue
    for track_id in (1, 2, 3, 4, 5, 3):
        analysis_queue.submit(track_id)
    assert begun.wait(10)
    assert analysis_queue.songs_left() == 5
    assert client.post("/api/tracks/analyze-first", json={"track_ids": [4, 99, 3]}).status_code == 204
    for _ in range(5):
        go.release()
    analysis_queue.wait_until_idle()
    assert order == [1, 4, 3, 2, 5] and analysis_queue.songs_left() == 0


def test_waiting_for_one_song_does_not_wait_for_the_rest(slow_queue):
    order, go, begun = slow_queue
    for track_id in (1, 2, 3):
        analysis_queue.submit(track_id)
    assert begun.wait(10)
    assert not analysis_queue.finish_first(3, timeout=0.05)
    go.release()
    go.release()
    assert analysis_queue.finish_first(3, timeout=10)
    assert order[:2] == [1, 3]
    assert analysis_queue.finish_first(12345, timeout=0), "a song that is not waiting is not waited for"

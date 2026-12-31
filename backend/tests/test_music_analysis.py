"""Vocal and section detection, energy, and the scores built on them."""

import json
import uuid

import numpy as np
import pytest
import soundfile as sf
from fastapi.testclient import TestClient

from app.audio_analysis.energy_analyzer import analyze_energy
from app.audio_analysis.phrase_classifier import classify_structure
from app.audio_analysis.vocal_detector import (
    STEP_SECONDS,
    _model,
    detect_vocal_activity,
    spans_from_probability,
    stereo_columns,
    vocal_features,
)
from app.database.connection import SessionLocal
from app.database.models import AnalysisStatus, Track, TrackAnalysis, TrackLyric
from app.main import app
from app.mixing.automix import plan_blend
from app.mixing.blend_score import score_blend
from app.mixing.smart_shuffle import score_track_pair
from app.services.mix_profile_service import get_mix_profile
from app.services.vocal_timing import get_sung_spans

client = TestClient(app)
SR = 22050


def band(seconds: float, seed: int, low: float, high: float, level: float) -> np.ndarray:
    """Chords with a drum on every beat at 120 BPM."""
    t = np.arange(int(seconds * SR)) / SR
    rng = np.random.default_rng(seed)
    tones = sum(np.sin(2 * np.pi * f * t) for f in np.linspace(low, high, 5)) / 5
    drums = rng.standard_normal(len(t)) * np.exp(-(t % 0.5) * 40)
    return (level * (0.6 * tones + 0.4 * drums)).astype(np.float32)


def profile(bpm=120.0, duration=200.0, phrase_start=None, vocals=()) -> dict:
    end = {"bpm": bpm, "steady": True}
    return {
        "duration": duration,
        "audible_start": 0.0,
        "music_end": duration - 5.0,
        "strong_end": duration - 6.0,
        "opening_db": -3.0,
        "bpm": bpm,
        "head": {**end, "downbeat": 0.5},
        "tail": {**end, "downbeat": duration - 60.0},
        "structure": {"phrase_start": phrase_start},
        "vocal_activity": {"vocal_segments": [{"start": a, "end": b} for a, b in vocals]},
    }


def test_model_fits_the_features():
    noise = np.random.default_rng(0).standard_normal((2, SR * 6)).astype(np.float32)
    features = vocal_features(noise, SR)
    assert features.shape == (int(6 / STEP_SECONDS), len(_model()["weights"]))
    assert np.isfinite(features).all()
    # A mono file has no stereo width to go by
    mono = vocal_features(noise[0], SR)
    assert not mono[:, stereo_columns()].any()
    assert mono[:, ~stereo_columns()].any()


@pytest.mark.parametrize("samples", [np.zeros(SR * 5), np.zeros(200), np.zeros((2, SR * 5))])
def test_silence_is_not_singing(samples):
    result = detect_vocal_activity(samples.astype(np.float32), SR)
    assert result["vocal_segments"] == [] and result["is_intro_instrumental"]


def test_short_pauses_and_blips_are_smoothed_over():
    p = np.zeros(80)
    p[8:20] = 0.9
    p[22:40] = 0.9  # half a second later: the same span
    p[60:62] = 0.9  # half a second long: a blip
    assert spans_from_probability(p, 20.0) == [(2.0, 10.0)]
    p[70:] = 0.9
    assert spans_from_probability(p, 19.8)[-1] == (17.5, 19.8)


def test_sections_start_where_the_music_changes():
    # 16, 32 and 16 seconds: 8, 16 and 8 bars at 120 BPM
    song = np.concatenate([band(16, 1, 200, 400, 0.1), band(32, 2, 500, 1500, 0.5), band(16, 3, 200, 400, 0.1)])
    result = classify_structure(song, SR, bpm=120.0, vocal_segments=[{"start": 18.0, "end": 46.0}])
    starts = [s["start"] for s in result["sections"]]
    assert any(abs(s - 16.0) < 2.1 for s in starts) and any(abs(s - 48.0) < 2.1 for s in starts)
    assert result["sections"][0]["label"] == "Intro" and result["sections"][-1]["label"] == "Outro"
    assert result["intro_end"] == pytest.approx(16.0, abs=2.1)
    assert result["outro_start"] == pytest.approx(48.0, abs=2.1)
    assert result["sections"][0]["start"] == 0.0
    assert result["sections"][-1]["end"] == pytest.approx(64.0, abs=0.1)
    for one, two in zip(result["sections"], result["sections"][1:]):
        assert one["end"] == two["start"]


def test_energy_tells_calm_from_lively():
    calm = analyze_energy(band(10, 1, 150, 300, 0.12), SR)["energy"]
    lively = analyze_energy(band(10, 1, 1000, 6000, 0.9), SR)["energy"]
    assert 0 <= calm < lively - 30 <= 100


def test_mixes_start_on_a_phrase_when_the_song_has_them():
    for offset in range(4):
        start = 140.0 + 2.0 * offset
        blend = plan_blend(profile(phrase_start=start), profile(), 95.0)
        assert blend["on_phrase"]
        assert ((blend["outgoing_start_cue"] - start) / 8.0) % 1 == pytest.approx(0.0, abs=0.01)
    assert not plan_blend(profile(), profile(), 95.0)["on_phrase"]


def test_scores_reflect_the_blend():
    clear = plan_blend(profile(), profile(), 95.0, outgoing_vocals=[(50, 150)], incoming_vocals=[(40, 90)])
    crowded = plan_blend(profile(), profile(), 95.0, outgoing_vocals=[(50, 200)], incoming_vocals=[(0, 90)])
    unmatched = plan_blend(profile(100), profile(140), 95.0)
    assert score_blend(clear)[1] == 100.0
    assert score_blend(crowded)[1] < 80.0
    assert score_blend(unmatched)[0] < score_blend(clear)[0]


def test_shuffle_prefers_songs_that_do_not_sing_over_each_other():
    def candidate(name: str, sung: list) -> dict:
        return {"id": name, "bpm": 120.0, "musical_key": "8B", "energy": 60.0, "mix_profile": profile(), "sung": sung}

    singing = candidate("a", [(100.0, 199.0)])
    waits, starts_at_once = candidate("b", [(30.0, 90.0)]), candidate("c", [(0.0, 90.0)])
    assert score_track_pair(singing, waits)[0] > score_track_pair(singing, starts_at_once)[0]


def test_older_analyses_are_upgraded(tmp_path):
    from app.config import settings

    path = settings.music_storage_resolved / f"{uuid.uuid4().hex}.wav"
    path.parent.mkdir(parents=True, exist_ok=True)
    sf.write(path, band(40, 1, 300, 2000, 0.5), SR)
    with SessionLocal() as db:
        track = Track(title="Old", file_path=str(path), format="wav", file_size=1, file_hash=path.stem, duration=40.0)
        track.analysis = TrackAnalysis(analysis_status=AnalysisStatus.COMPLETED, bpm=99.0, energy=1.0, musical_key="8B")
        db.add(track)
        db.commit()
        profile_ = get_mix_profile(track, db)
        db.refresh(track.analysis)
        assert track.analysis.bpm == pytest.approx(120.0, abs=0.3)
        assert track.analysis.energy == profile_["energy"]["energy"]
        assert json.loads(track.analysis.phrase_boundaries)["sections"]
        assert track.analysis.musical_key == "8B"

        # The detector fills in until there are lyrics, which are more exact
        detected = [(v["start"], v["end"]) for v in profile_["vocal_activity"]["vocal_segments"]]
        assert get_sung_spans(track, profile_) == detected
        track.lyrics = TrackLyric(synced_lyrics="[00:10.00] hello there", duration=40.0)
        db.commit()
        assert get_sung_spans(track, profile_)[0][0] == 10.0
        track_id = track.id
    client.delete(f"/api/tracks/{track_id}")

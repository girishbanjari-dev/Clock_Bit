"""Loudness measurement, and which kind of transition a pair of songs gets."""

import numpy as np
import pytest
import soundfile as sf
from fastapi.testclient import TestClient

from app.audio_analysis.loudness import measure_loudness, trim_for
from app.audio_analysis.mix_profile import build_mix_profile
from app.main import app
from app.mixing.automix import build_eq_automation, build_filter_automation, plan_blend
from app.services import analysis_queue

client = TestClient(app)
RATE = 48000


def tone(level_db: float, seconds: float = 5.0, rate: int = RATE, freq: float = 997.0) -> np.ndarray:
    t = np.arange(int(seconds * rate)) / rate
    return 10 ** (level_db / 20) * np.sin(2 * np.pi * freq * t)


def profile(bpm=120.0, duration=200.0, steady=True, quiet_ending=1.0, opening_db=-3.0) -> dict:
    return {
        "duration": duration,
        "audible_start": 0.1,
        "music_end": duration - 5.0,
        "strong_end": duration - 5.0 - quiet_ending,
        "opening_db": opening_db,
        "bpm": bpm,
        "head": {"bpm": bpm, "downbeat": 0.5, "steady": steady},
        "tail": {"bpm": bpm, "downbeat": duration - 60.0, "steady": steady},
    }


@pytest.mark.parametrize("rate", [44100, 48000])
def test_loudness_matches_the_reference_tone(tmp_path, rate):
    # BS.1770: a 997 Hz sine at 0 dBFS in one channel measures -3.01 LUFS
    path = tmp_path / "tone.wav"
    silence = np.zeros(int(rate * 5.0))
    sf.write(path, np.column_stack([tone(-20.0, rate=rate), silence]), rate, subtype="FLOAT")
    result = measure_loudness(path)
    assert result["lufs"] == pytest.approx(-23.01, abs=0.1)
    assert result["peak_db"] == pytest.approx(-20.0, abs=0.05)


def test_silence_between_sounds_does_not_lower_loudness(tmp_path):
    loud, gaps = tmp_path / "loud.wav", tmp_path / "gaps.wav"
    sf.write(loud, tone(-10.0), RATE)
    sf.write(gaps, np.concatenate([tone(-10.0), np.zeros(RATE * 20)]), RATE)
    assert measure_loudness(gaps)["lufs"] == pytest.approx(measure_loudness(loud)["lufs"], abs=0.3)
    sf.write(gaps, np.zeros(RATE * 2), RATE)
    assert measure_loudness(gaps)["lufs"] is None


def test_trim_evens_songs_out_without_clipping():
    assert trim_for({"lufs": -6.0, "peak_db": 0.0}, -12.0) == -6.0
    assert trim_for({"lufs": -15.0, "peak_db": -10.0}, -12.0) == 3.0
    # No room to turn it up
    assert trim_for({"lufs": -15.0, "peak_db": -0.1}, -12.0) == 0.0
    assert trim_for({"lufs": None, "peak_db": None}, -12.0) == 0.0


def test_levels_endpoint(tmp_path):
    path = tmp_path / "loud.wav"
    sf.write(path, np.column_stack([tone(-3.0, 4.0)] * 2), RATE)
    track_id = client.post(
        "/api/tracks/import", files={"file": ("loud.wav", path.read_bytes(), "audio/wav")}
    ).json()["track"]["id"]
    try:
        body = client.get(f"/api/tracks/{track_id}/levels").json()
        assert body["trim_db"] == pytest.approx(-12.0 - body["loudness_lufs"], abs=0.02)
        analysis_queue.wait_until_idle()
        assert client.get(f"/api/tracks/{track_id}/levels").json() == body
    finally:
        client.delete(f"/api/tracks/{track_id}")
    assert client.get(f"/api/tracks/{track_id}/levels").status_code == 404


def test_quiet_endings_and_openings_are_found():
    rng = np.random.default_rng(3)
    noise = rng.standard_normal(22050 * 60).astype(np.float32) * 0.2
    noise[: 22050 * 8] *= 0.1
    noise[22050 * 48 :] *= 0.35
    result = build_mix_profile(noise, 22050)
    assert result["strong_end"] == pytest.approx(48.0, abs=1.5)
    assert result["music_end"] > 58.0
    assert result["opening_db"] < -15.0


@pytest.mark.parametrize(
    ("outgoing", "incoming", "harmonic", "kind"),
    [
        (profile(120), profile(122), 95.0, "bass_swap"),
        (profile(120), profile(122), 30.0, "filter"),
        (profile(120, quiet_ending=10), profile(122), 95.0, "breakdown"),
        (profile(120, quiet_ending=10), profile(170), 95.0, "breakdown"),
        (profile(100), profile(125), 95.0, "echo"),
        (profile(100), profile(125, opening_db=-20), 95.0, "soft_fade"),
        (profile(100, steady=False), profile(100), 95.0, "soft_fade"),
    ],
)
def test_transition_fits_the_pair(outgoing, incoming, harmonic, kind):
    blend = plan_blend(outgoing, incoming, harmonic)
    assert blend["type"] == kind
    assert blend["outgoing_start_cue"] > 0
    assert blend["outgoing_start_cue"] + blend["duration"] <= outgoing["duration"]


def test_echo_cuts_on_a_bar_and_after_the_singing():
    out = profile(100.0)
    blend = plan_blend(out, profile(125.0), 95.0)
    bars = (blend["outgoing_start_cue"] - out["tail"]["downbeat"]) * 100.0 / 240.0
    assert bars == pytest.approx(round(bars))
    assert blend["shape"] == "cut" and build_eq_automation(blend) == []
    singing = plan_blend(out, profile(125.0), 95.0, outgoing_vocals=[(150.0, 193.0)])
    assert singing["outgoing_start_cue"] >= 192.25


def test_listener_choices_rule_out_an_echo():
    out, into = profile(100.0), profile(125.0)
    assert plan_blend(out, into, 95.0, style="smooth")["type"] == "soft_fade"
    assert plan_blend(out, into, 95.0, beat_matching=False)["type"] == "soft_fade"
    assert plan_blend(out, into, 95.0, target_duration=10.0)["duration"] == pytest.approx(10.0)


def test_quiet_intros_are_laid_over_the_outgoing_song():
    blend = plan_blend(profile(), profile(opening_db=-15.0), 95.0)
    usual = plan_blend(profile(), profile(), 95.0)
    assert (blend["shape"], usual["shape"]) == ("overlay", "blend")
    assert blend["swap_time"] / blend["duration"] > usual["swap_time"] / usual["duration"]
    assert blend["outgoing_start_cue"] + blend["duration"] <= 195.0


def test_filters_only_sweep_when_keys_clash():
    clash = plan_blend(profile(), profile(), 30.0)
    points = build_filter_automation(clash)
    assert [p["time_offset"] for p in points] == sorted(p["time_offset"] for p in points)
    assert points[-1]["deck_a"] > 1000 and points[-1]["deck_b"] == 10.0
    assert all(p[deck] > 0 for p in points for deck in ("deck_a", "deck_b"))
    assert build_filter_automation(plan_blend(profile(), profile(), 95.0)) == []

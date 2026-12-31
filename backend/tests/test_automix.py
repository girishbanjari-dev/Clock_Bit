"""AutoMix: beat grids, blend planning, and profile caching."""

import numpy as np
import pytest
import soundfile as sf

from app.audio_analysis import mix_profile
from app.audio_analysis.mix_profile import SAMPLE_RATE, build_mix_profile, ensure_mix_profile, load_mix_profile
from app.mixing.automix import build_eq_automation, match_tempo, plan_blend
from app.services.track_service import delete_track_caches


def make_song(bpm: float, first_beat: float = 1.0, seconds: float = 60.0, silence: float = 0.0) -> np.ndarray:
    """A drum loop with a bass note and a new chord on the first beat of each bar."""
    rng = np.random.default_rng(1)
    y = np.zeros(int((seconds + silence) * SAMPLE_RATE))
    beat = 60.0 / bpm
    chords = [(262, 330, 392), (220, 262, 330), (175, 220, 262), (196, 247, 294)]
    for i, start in enumerate(np.arange(first_beat, seconds - 4 * beat, beat)):
        t = np.arange(int(0.12 * SAMPLE_RATE)) / SAMPLE_RATE
        at = int(start * SAMPLE_RATE)
        y[at : at + len(t)] += 0.4 * rng.standard_normal(len(t)) * np.exp(-t * 60)
        if i % 4 == 0:
            y[at : at + len(t)] += 0.8 * np.sin(2 * np.pi * 60 * t) * np.exp(-t * 20)
            long = np.arange(int(4 * beat * SAMPLE_RATE)) / SAMPLE_RATE
            for freq in chords[i // 4 % 4]:
                y[at : at + len(long)] += 0.08 * np.sin(2 * np.pi * freq * long)
    return y.astype(np.float32)


def profile(bpm: float, *, steady: bool = True, duration: float = 200.0) -> dict:
    return {
        "duration": duration,
        "audible_start": 0.2,
        "music_end": duration - 5.0,
        "strong_end": duration - 6.0,
        "opening_db": -3.0,
        "bpm": bpm,
        "head": {"bpm": bpm, "downbeat": 0.5, "steady": steady},
        "tail": {"bpm": bpm, "downbeat": duration - 50.0, "steady": steady},
    }


@pytest.mark.parametrize("bpm", [97.0, 124.0, 128.5])
def test_beat_grid_is_accurate_to_milliseconds(bpm):
    result = build_mix_profile(make_song(bpm), SAMPLE_RATE)
    assert result["bpm"] == pytest.approx(bpm, abs=0.1)
    for end in ("head", "tail"):
        assert result[end]["steady"]
        assert result[end]["bpm"] == pytest.approx(bpm, rel=0.0005)
        bars = (result[end]["downbeat"] - 1.0) * bpm / 240.0
        assert abs(bars - round(bars)) * 240.0 / bpm < 0.03


def test_trailing_silence_is_not_counted_as_music():
    result = build_mix_profile(make_song(120.0, silence=8.0), SAMPLE_RATE)
    assert result["duration"] == pytest.approx(68.0, abs=0.1)
    assert 54.0 < result["music_end"] < 62.0


def test_unsteady_and_silent_audio_is_not_beat_matched():
    noise = np.random.default_rng(2).standard_normal(SAMPLE_RATE * 40).astype(np.float32) * 0.1
    assert not build_mix_profile(noise, SAMPLE_RATE)["head"]["steady"]
    assert build_mix_profile(np.zeros(SAMPLE_RATE * 40, dtype=np.float32), SAMPLE_RATE)["bpm"] is None


def test_half_time_songs_are_matched():
    counted, gap = match_tempo(140.0, 71.0)
    assert counted == 142.0
    assert gap < 0.02


def test_matched_blend_starts_on_a_bar_and_ends_with_the_song():
    out, into = profile(128.0), profile(124.0)
    blend = plan_blend(out, into, harmonic_score=95.0)
    assert blend["beat_matched"] and blend["beats"] == 32
    bars = (blend["outgoing_start_cue"] - out["tail"]["downbeat"]) * 128.0 / 240.0
    assert bars == pytest.approx(round(bars))
    assert blend["incoming_start_cue"] == 0.5
    # 32 beats while the tempo glides from 128 to 124
    assert blend["duration"] == pytest.approx(32 * 60 / 126)
    assert blend["outgoing_start_cue"] + blend["duration"] <= out["duration"]


def test_poor_fits_get_shorter_or_unmatched_blends():
    good = plan_blend(profile(120.0), profile(121.0), harmonic_score=95.0)
    clash = plan_blend(profile(120.0), profile(121.0), harmonic_score=40.0)
    assert clash["beat_matched"] and clash["duration"] < good["duration"]
    for other in (profile(150.0), profile(121.0, steady=False)):
        assert not plan_blend(profile(120.0), other, harmonic_score=95.0)["beat_matched"]
    assert not plan_blend(profile(120.0), profile(121.0), 95.0, beat_matching=False)["beat_matched"]


def test_requested_length_is_kept_to_whole_bars():
    blend = plan_blend(profile(120.0), profile(120.0), 95.0, target_duration=9.0)
    assert blend["beats"] % 4 == 0
    assert blend["duration"] == pytest.approx(9.0, abs=1.01)


def test_only_one_song_has_bass_at_a_time():
    blend = plan_blend(profile(120.0), profile(126.0), 95.0)
    points = build_eq_automation(blend)
    times = [p["time_offset"] for p in points]
    assert times == sorted(times)
    assert all((p["deck_a"]["low"] == 0) != (p["deck_b"]["low"] == 0) for p in points)


def test_profile_cache_belongs_to_one_file(tmp_path):
    first, second = tmp_path / "a.wav", tmp_path / "b.wav"
    sf.write(first, make_song(100.0, seconds=30.0), SAMPLE_RATE)
    sf.write(second, make_song(125.0, seconds=30.0), SAMPLE_RATE)
    assert ensure_mix_profile(987654, first)["bpm"] == pytest.approx(100.0, abs=0.2)
    # The ID was reused for a different upload
    assert load_mix_profile(987654, second) is None
    assert ensure_mix_profile(987654, second)["bpm"] == pytest.approx(125.0, abs=0.2)
    delete_track_caches(987654)
    assert not mix_profile._profile_file(987654).exists()

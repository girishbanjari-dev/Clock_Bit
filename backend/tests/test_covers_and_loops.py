"""Album covers, and transitions that hold a song on a few bars."""

import io
import struct
import uuid
import zlib

import numpy as np
import pytest
import soundfile as sf
from fastapi.testclient import TestClient
from PIL import Image

from app.config import settings
from app.database.connection import SessionLocal
from app.database.models import Track
from app.main import app
from app.mixing.automix import build_filter_automation, plan_blend
from app.services import analysis_queue
from app.services.cover_service import find_missing_covers, main_color
from app.services.loop_clip import cut_loop

client = TestClient(app)
SR = 22050


def jpeg(color, size=(300, 200)) -> bytes:
    data = io.BytesIO()
    Image.new("RGB", size, color).save(data, "JPEG")
    return data.getvalue()


def flac_with_cover(picture: bytes, path) -> bytes:
    """A second of noise with a picture block, as music shops add it."""
    sf.write(path, np.random.default_rng(zlib.crc32(picture)).uniform(-0.1, 0.1, SR), SR)
    data = path.read_bytes()
    mime = b"image/jpeg"
    block = struct.pack(">II", 3, len(mime)) + mime + struct.pack(">IIIIII", 0, 300, 200, 24, 0, len(picture)) + picture
    # After the first block, which has to be the stream info
    return data[:42] + bytes([6]) + len(block).to_bytes(3, "big") + block + data[42:]


@pytest.fixture
def imported(tmp_path):
    ids = []

    def _import(picture: bytes | None):
        path = tmp_path / f"{uuid.uuid4().hex}.flac"
        if picture is None:
            sf.write(path, np.random.default_rng().uniform(-0.1, 0.1, SR), SR)
            data = path.read_bytes()
        else:
            data = flac_with_cover(picture, path)
        track = client.post("/api/tracks/import", files={"file": (path.name, data, "audio/flac")}).json()["track"]
        ids.append(track["id"])
        return track

    yield _import
    analysis_queue.wait_until_idle()
    for track_id in ids:
        client.delete(f"/api/tracks/{track_id}")


def test_cover_is_shown_in_two_sizes_with_its_colour(imported):
    track = imported(jpeg((200, 30, 40)))
    red, green, blue = (int(track["cover_color"][i : i + 2], 16) for i in (1, 3, 5))
    assert red > 180 and green < 60 and blue < 70
    for size, side in (("small", 144), ("large", 200)):
        answer = client.get(f"/api/tracks/{track['id']}/cover?size={size}")
        assert answer.headers["content-type"] == "image/jpeg" and "immutable" in answer.headers["cache-control"]
        assert Image.open(io.BytesIO(answer.content)).size == (side, side)
    files = list(settings.cover_path_resolved.glob(f"{track['file_hash']}*"))
    assert len(files) == 2
    client.delete(f"/api/tracks/{track['id']}")
    assert not any(file.exists() for file in files)


@pytest.mark.parametrize("picture", [None, b"not a picture"])
def test_songs_without_a_usable_cover_say_so(imported, picture):
    track = imported(picture)
    assert track["cover_color"] == ""
    assert client.get(f"/api/tracks/{track['id']}/cover").status_code == 404


def test_covers_of_older_songs_are_found_later(imported):
    track = imported(jpeg((20, 90, 220)))
    with SessionLocal() as db:
        db.query(Track).filter(Track.id == track["id"]).update({"cover_color": None})
        db.commit()
        find_missing_covers(db)
        assert db.get(Track, track["id"]).cover_color == track["cover_color"]


def test_the_vivid_colour_wins_over_a_grey_background():
    picture = Image.new("RGB", (100, 100), (128, 128, 128))
    picture.paste((240, 150, 20), (0, 0, 100, 35))
    assert main_color(picture)[1:3] > "c0"
    assert main_color(Image.new("RGB", (10, 10), (90, 90, 90))) == "#5a5a5a"


def test_loops_repeat_without_a_jump(tmp_path):
    t = np.arange(SR * 6) / SR
    # Does not fit the loop length, so a plain cut would jump
    path = tmp_path / "tone.wav"
    sf.write(path, 0.5 * np.sin(2 * np.pi * 97.3 * t), SR, subtype="FLOAT")
    clip, rate = sf.read(io.BytesIO(cut_loop(path, 1.0, 2.0)))
    assert len(clip) == pytest.approx(2.0 * rate, abs=1)
    twice = np.concatenate([clip, clip])
    usual = np.abs(np.diff(clip[: rate // 2])).max()
    assert np.abs(np.diff(twice))[len(clip) - 50 : len(clip) + 50].max() < 1.6 * usual
    with pytest.raises(ValueError):
        cut_loop(path, 5.0, 2.0)


def test_loud_loops_are_held_to_the_level_they_follow(tmp_path):
    rng = np.random.default_rng(1)
    path = tmp_path / "fading.wav"
    sf.write(path, np.concatenate([rng.uniform(-0.8, 0.8, SR * 4), rng.uniform(-0.08, 0.08, SR * 4)]), SR)

    def level(**kwargs):
        clip, _ = sf.read(io.BytesIO(cut_loop(path, 1.0, 2.0, **kwargs)))
        return 20 * np.log10(np.sqrt(np.mean(clip**2)))

    assert level() - level(follows=8.0) == pytest.approx(17.0, abs=0.3)  # 20 dB apart, 3 allowed
    assert level() == pytest.approx(level(follows=4.0), abs=0.01)


def test_clip_endpoint(imported):
    track = imported(None)
    url = f"/api/tracks/{track['id']}/clip"
    answer = client.get(url, params={"start": 0.2, "length": 0.5})
    assert answer.status_code == 200 and answer.content[:4] == b"RIFF"
    assert client.get(url, params={"start": 0.9, "length": 0.5}).status_code == 422
    assert client.get(url, params={"start": 0, "length": 500}).status_code == 422


def profile(bpm=120.0, energy=80.0) -> dict:
    end = {"bpm": bpm, "steady": True}
    return {
        "duration": 200.0, "audible_start": 0.0, "music_end": 196.0, "strong_end": 195.0, "opening_db": -3.0, "bpm": bpm,
        "head": {**end, "downbeat": 0.5}, "tail": {**end, "downbeat": 140.0},
        "structure": {"phrase_start": None, "sections": [{"start": 0.0, "end": 200.0, "label": "Verse", "energy": energy}]},
    }


SUNG_TO_THE_END = [(100.0, 171.0), (180.5, 195.5)]


def test_a_song_sung_to_its_end_is_held_on_bars_without_vocals():
    blend = plan_blend(profile(), profile(123.0), 95.0, outgoing_vocals=SUNG_TO_THE_END, incoming_vocals=[(1.0, 60.0)])
    assert blend["type"] == "loop"
    start, length = blend["loop"]["start"], blend["loop"]["length"]
    assert 171.0 <= start and start + length <= 180.5
    assert ((blend["outgoing_start_cue"] - start) / length) % 1 == pytest.approx(0.0, abs=0.001)
    assert blend["faded_vocals"] <= 0.75 and blend["shared_vocals"] == 0
    points = build_filter_automation(blend)
    assert points[-1]["deck_a"] > points[0]["deck_a"]


@pytest.mark.parametrize(
    ("outgoing", "incoming", "vocals"),
    [
        (profile(), profile(), [(100.0, 170.0)]),  # Nothing to avoid
        (profile(), profile(), [(60.0, 195.5)]),  # No bars without vocals
        (profile(energy=20.0), profile(), SUNG_TO_THE_END),  # Too quiet to carry on
        (profile(), profile(136.0), SUNG_TO_THE_END),  # Would have to be stretched too far
    ],
)
def test_loops_are_only_used_where_they_help(outgoing, incoming, vocals):
    assert plan_blend(outgoing, incoming, 95.0, outgoing_vocals=vocals, incoming_vocals=[])["type"] != "loop"


def test_mixes_vary_when_two_ways_fit():
    assert plan_blend(profile(), profile(), 95.0)["type"] == "bass_swap"
    assert plan_blend(profile(), profile(), 95.0, last_type="bass_swap")["type"] == "filter"
    assert plan_blend(profile(), profile(), 95.0, last_type="filter")["type"] == "bass_swap"

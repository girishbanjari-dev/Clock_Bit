"""Playing songs from the user's own folders, without copying or changing them."""

import os
import shutil

import numpy as np
import pytest
import soundfile as sf
from fastapi.testclient import TestClient

from app.config import settings
from app.database.connection import SessionLocal
from app.database.models import LocalFile, MusicFolder, Track
from app.main import app
from app.services import analysis_queue, file_dialog, folder_service
from app.services.analysis_queue import analyze_track

client = TestClient(app)
SR = 22050


def song(path, seed, seconds=2.0):
    path.parent.mkdir(parents=True, exist_ok=True)
    sf.write(path, np.random.default_rng(seed).uniform(-0.1, 0.1, int(SR * seconds)), SR)
    return path


@pytest.fixture
def music(tmp_path, monkeypatch):
    """A folder of music. Analysis is only noted, as it is tested elsewhere."""
    queued = []
    monkeypatch.setattr(analysis_queue, "submit", queued.append)
    root = tmp_path / "Music"
    root.mkdir()
    root_queued.clear()
    root_queued.append(queued)
    yield root
    folder_service.wait_until_idle()
    with SessionLocal() as db:
        for track in db.query(Track).filter(Track.format.in_(["flac", "wav", "mp3"])).all():
            if track.linked or track.title.startswith("Own"):
                folder_service.remove_track(db, track)
        db.query(LocalFile).delete()
        db.query(MusicFolder).delete()
        db.commit()


root_queued: list = []


def add(path):
    answer = client.post("/api/folders", json={"path": str(path)})
    folder_service.wait_until_idle()
    return answer


def rescan():
    client.post("/api/folders/scan")
    folder_service.wait_until_idle()


def library():
    tracks = client.get("/api/tracks?limit=200").json()["tracks"]
    return {t["title"]: t for t in tracks if t["linked"]}


def listing():
    return client.get("/api/folders").json()


def test_songs_play_from_the_folder_and_nothing_is_copied(music):
    first = song(music / "Album" / "one.flac", 1)
    song(music / "two.wav", 2)
    (music / "notes.txt").write_text("x")
    (music / "three.m4a").write_bytes(b"x")
    (music / "broken.mp3").write_bytes(b"not music")
    before = set(settings.music_storage_resolved.glob("*")) if settings.music_storage_resolved.exists() else set()
    assert add(music).status_code == 201

    tracks = library()
    assert set(tracks) == {"One", "Two"}
    assert len(root_queued[0]) == 2
    answer = client.get(f"/api/tracks/{tracks['One']['id']}/stream", headers={"Range": "bytes=0-99"})
    assert answer.status_code == 206 and answer.content == first.read_bytes()[:100]
    now = set(settings.music_storage_resolved.glob("*")) if settings.music_storage_resolved.exists() else set()
    assert now == before
    state = listing()
    assert state["folders"][0]["song_count"] == 2 and state["folders"][0]["available"]
    assert (state["scan"]["added"], state["scan"]["unsupported"], state["scan"]["unreadable"]) == (2, 1, 1)


def test_an_imported_song_moves_to_the_original_and_keeps_everything(music):
    original = song(music / "own song.flac", 3)
    with open(original, "rb") as file:
        track = client.post("/api/tracks/import", files={"file": ("Own song.flac", file)}).json()["track"]
    analyze_track(track["id"])
    analysed = client.get(f"/api/tracks/{track['id']}/deck").json()
    copy = settings.music_storage_resolved / f"{track['file_hash']}.flac"
    state = listing()["copies"]
    assert copy.is_file() and state["spare_count"] == 0

    add(music)
    linked = client.get(f"/api/tracks/{track['id']}").json()
    assert linked["linked"] and linked["file_path"] == str(original)
    assert linked["analysis_status"] == "completed"
    assert len(root_queued[0]) == 1, "only the import itself was queued"
    state = listing()["copies"]
    assert (state["spare_count"], state["spare_bytes"]) == (1, original.stat().st_size)

    # Its analysis still counts, although the file has another name now
    from app.services.mix_profile_service import cached_mix_profile

    with SessionLocal() as db:
        assert cached_mix_profile(db.get(Track, track["id"]))
    assert client.get(f"/api/tracks/{track['id']}/deck").json() == analysed

    assert client.delete("/api/folders/copies").json() == {"count": 1, "bytes": original.stat().st_size}
    assert not copy.exists() and original.is_file()
    assert client.get(f"/api/tracks/{track['id']}/stream").status_code == 200


def test_a_copy_is_kept_when_the_original_has_changed(music):
    original = song(music / "own song.flac", 4)
    with open(original, "rb") as file:
        track = client.post("/api/tracks/import", files={"file": ("Own song.flac", file)}).json()["track"]
    add(music)
    song(original, 5)
    assert listing()["copies"]["spare_count"] == 0
    assert client.delete("/api/folders/copies").json()["count"] == 0
    assert (settings.music_storage_resolved / f"{track['file_hash']}.flac").is_file()


def test_songs_that_move_or_disappear(music):
    path = song(music / "one.flac", 6)
    add(music)
    track_id = library()["One"]["id"]

    moved = music / "Sorted" / "first.flac"
    moved.parent.mkdir()
    shutil.move(path, moved)
    rescan()
    assert client.get(f"/api/tracks/{track_id}").json()["file_path"] == str(moved)

    away = music.parent / "unplugged"
    os.rename(music, away)
    rescan()
    assert client.get(f"/api/tracks/{track_id}").json()["missing"]
    assert not listing()["folders"][0]["available"]
    assert client.get(f"/api/tracks/{track_id}/stream").status_code == 404
    os.rename(away, music)
    rescan()
    assert not client.get(f"/api/tracks/{track_id}").json()["missing"]


def test_a_changed_file_is_read_again(music):
    path = song(music / "one.flac", 7)
    add(music)
    before = library()["One"]
    song(path, 8, seconds=3)
    rescan()
    after = library()["One"]
    assert after["id"] == before["id"] and after["file_hash"] != before["file_hash"]
    assert after["duration"] == 3.0 and after["analysis_status"] == "pending"
    assert root_queued[0] == [before["id"], before["id"]]


def test_unchanged_files_are_not_read_twice(music, monkeypatch):
    song(music / "one.flac", 9)
    shutil.copy(music / "one.flac", music / "the same.flac")
    add(music)
    assert len(library()) == 1
    monkeypatch.setattr(folder_service, "compute_file_hash", lambda file: pytest.fail("read again"))
    rescan()
    assert folder_service.progress.unreadable == 0 and len(library()) == 1


def test_a_deleted_song_leaves_the_library_but_not_the_disk(music):
    path = song(music / "one.flac", 10)
    twin = shutil.copy(path, music / "twin.flac")
    add(music)
    client.delete(f"/api/tracks/{next(iter(library().values()))['id']}")
    rescan()
    assert library() == {} and path.is_file() and os.path.isfile(twin)
    # Until it is asked for again
    folder = listing()["folders"][0]["id"]
    assert client.delete(f"/api/folders/{folder}").json() == {"removed": 0}
    add(music)
    assert len(library()) == 1


def test_removing_a_folder_keeps_its_files(music):
    path = song(music / "one.flac", 11)
    add(music)
    folder = listing()["folders"][0]["id"]
    assert client.delete(f"/api/folders/{folder}").json() == {"removed": 1}
    assert path.is_file() and library() == {} and listing()["folders"] == []
    assert client.delete(f"/api/folders/{folder}").status_code == 404


def test_removing_a_folder_goes_back_to_the_copy_if_there_is_one(music):
    original = song(music / "own song.flac", 12)
    with open(original, "rb") as file:
        track = client.post("/api/tracks/import", files={"file": ("Own song.flac", file)}).json()["track"]
    add(music)
    assert client.delete(f"/api/folders/{listing()['folders'][0]['id']}").json() == {"removed": 0}
    now = client.get(f"/api/tracks/{track['id']}").json()
    assert not now["linked"] and client.get(f"/api/tracks/{track['id']}/stream").status_code == 200


def test_folders_inside_each_other_count_once(music):
    song(music / "Rock" / "one.flac", 13)
    add(music / "Rock")
    assert add(music).status_code == 201
    assert [f["path"] for f in listing()["folders"]] == [str(music)]
    refused = add(music / "Rock")
    assert refused.status_code == 400 and "already" in refused.json()["detail"]
    assert len(library()) == 1


def test_folders_that_make_no_sense_are_refused(music):
    settings.music_storage_resolved.mkdir(parents=True, exist_ok=True)
    for path in ("", "Music", str(music / "nowhere"), str(settings.music_storage_resolved)):
        assert add(path).status_code == 400, path


def test_single_songs_can_be_added(music, tmp_path):
    path = song(tmp_path / "elsewhere" / "alone.flac", 14)
    song(tmp_path / "elsewhere" / "other.flac", 15)
    assert client.post("/api/folders/files", json={"paths": [str(path)]}).status_code == 202
    folder_service.wait_until_idle()
    assert set(library()) == {"Alone"}
    assert client.post("/api/folders/files", json={"paths": [str(tmp_path / "x.exe")]}).status_code == 400


def test_long_recordings_are_left_out(music, monkeypatch):
    monkeypatch.setattr(folder_service, "LONGEST_SONG_MINUTES", 0.05)
    song(music / "mix.flac", 16, seconds=5)
    add(music)
    assert library() == {} and folder_service.progress.too_long == 1


def test_only_added_files_can_be_played(music, tmp_path):
    secret = song(tmp_path / "private.flac", 17)
    with SessionLocal() as db:
        track = Track(title="Own x", file_path=str(secret), format="flac", file_size=1, file_hash="f" * 64)
        db.add(track)
        db.commit()
        assert client.get(f"/api/tracks/{track.id}/stream").status_code == 403


def test_other_websites_cannot_use_the_folders(music):
    for origin, status in (("https://evil.example", 403), ("http://localhost:5173", 202)):
        assert client.post("/api/folders/scan", headers={"Origin": origin}).status_code == status
    folder_service.wait_until_idle()


def test_choosing_in_the_system_window(monkeypatch):
    class Result:
        returncode, stdout = 0, b'["C:/M\\u00fcsic"]'

    monkeypatch.setattr(file_dialog.subprocess, "run", lambda *_, **__: Result)
    assert client.post("/api/folders/choose", json={"kind": "folder"}).json() == {"paths": ["C:/M\u00fcsic"]}
    Result.returncode = 1
    assert client.post("/api/folders/choose", json={"kind": "files"}).status_code == 503


def test_missing_songs_are_not_suggested(music):
    song(music / "one.flac", 18)
    song(music / "two.flac", 19)
    add(music)
    tracks = library()
    for track in tracks.values():
        analyze_track(track["id"])
    url = f"/api/transitions/recommendations/{tracks['One']['id']}?limit=100"
    assert tracks["Two"]["id"] in [r["track_id"] for r in client.get(url).json()]
    (music / "two.flac").unlink()
    rescan()
    assert tracks["Two"]["id"] not in [r["track_id"] for r in client.get(url).json()]

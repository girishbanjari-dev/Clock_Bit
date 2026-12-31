"""Database upgrades, large libraries, and failing gracefully."""

import errno
import json
import sqlite3
import subprocess
import sys
import time
import uuid

import numpy as np
import pytest
from fastapi.testclient import TestClient

from app.api.routes import tracks as tracks_route
from app.config import settings
from app.database import migrations
from app.database.connection import SessionLocal, engine
from app.database.migrations import MIGRATIONS, MigrationError, migrate
from app.database.models import AnalysisStatus, Track, TrackAnalysis
from app.main import app
from app.services import analysis_queue
from app.mixing.shortlist import SongIndex, closest
from app.mixing.smart_shuffle import optimize_smart_shuffle
from app.single_instance import claim_library

client = TestClient(app)

# The schema before migrations existed, as created by the first releases
FIRST_SCHEMA = """
CREATE TABLE tracks (id INTEGER PRIMARY KEY, title VARCHAR(500) NOT NULL, artist VARCHAR(500), album VARCHAR(500),
  file_path VARCHAR(1000) NOT NULL UNIQUE, duration FLOAT, format VARCHAR(10) NOT NULL, file_size INTEGER NOT NULL,
  file_hash VARCHAR(64) NOT NULL, created_at DATETIME NOT NULL, updated_at DATETIME NOT NULL);
CREATE TABLE track_analyses (id INTEGER PRIMARY KEY, track_id INTEGER NOT NULL UNIQUE REFERENCES tracks (id),
  bpm FLOAT, musical_key VARCHAR(10), key_confidence FLOAT, energy FLOAT, beat_positions TEXT,
  phrase_boundaries TEXT, vocal_activity TEXT, analysis_status VARCHAR(10) NOT NULL,
  created_at DATETIME NOT NULL, updated_at DATETIME NOT NULL);
CREATE TABLE playlists (id INTEGER PRIMARY KEY, name VARCHAR(500) NOT NULL);
CREATE TABLE playlist_tracks (id INTEGER PRIMARY KEY, playlist_id INTEGER NOT NULL REFERENCES playlists (id),
  track_id INTEGER NOT NULL REFERENCES tracks (id), position INTEGER NOT NULL);
CREATE TABLE transition_history (id INTEGER PRIMARY KEY, from_track_id INTEGER NOT NULL REFERENCES tracks (id),
  to_track_id INTEGER NOT NULL REFERENCES tracks (id), created_at DATETIME NOT NULL);
"""


@pytest.fixture
def old_database(tmp_path, monkeypatch):
    """A first-release database: one song stored normally, one moved, one elsewhere, one lost."""
    music = tmp_path / "music"
    music.mkdir()
    elsewhere = tmp_path / "elsewhere.flac"
    for file in (music / "a.flac", music / "b.flac", elsewhere):
        file.write_bytes(b"x")
    monkeypatch.setattr(settings, "MUSIC_STORAGE_PATH", str(music))
    path = tmp_path / "db" / "library.db"
    path.parent.mkdir()
    db = sqlite3.connect(path)
    db.execute("PRAGMA journal_mode=WAL")
    db.executescript(FIRST_SCHEMA)
    stored = [music / ".." / "music" / "a.flac", "X:/old place/music/b.flac", elsewhere, "X:/gone/c.flac"]
    for i, file in enumerate(stored, 1):
        db.execute("INSERT INTO tracks VALUES (?, ?, 'x', 'y', ?, 9.5, 'flac', 1, ?, 'now', 'now')", (i, f"T{i}", str(file), f"h{i}"))
        db.execute("INSERT INTO track_analyses (id, track_id, bpm, analysis_status, created_at, updated_at) VALUES (?, ?, 120.5, 'COMPLETED', 'now', 'now')", (i, i))
    db.execute("INSERT INTO playlists VALUES (1, 'Mine')")
    db.execute("INSERT INTO playlist_tracks VALUES (1, 1, 2, 1)")
    db.execute("INSERT INTO transition_history VALUES (1, 1, 2, 'now')")
    db.commit()
    db.close()
    yield path


def read(path, sql):
    db = sqlite3.connect(path)
    try:
        return db.execute(sql).fetchall()
    finally:
        db.close()


def test_old_library_is_upgraded_and_backed_up(old_database):
    before = read(old_database, "SELECT id, title, duration FROM tracks")
    backup = migrate(old_database)
    assert read(old_database, "PRAGMA user_version") == [(len(MIGRATIONS),)]
    assert read(old_database, "SELECT id, title, duration FROM tracks") == before
    assert read(old_database, "SELECT bpm, profile_version FROM track_analyses WHERE id = 1") == [(120.5, None)]
    a, b, elsewhere, gone = (row[0] for row in read(old_database, "SELECT file_path FROM tracks ORDER BY id"))
    assert (a, b) == ("a.flac", "b.flac")
    assert elsewhere.endswith("elsewhere.flac") and len(elsewhere) > 20
    assert gone.endswith("c.flac") and "gone" in gone
    # The backup holds everything as it was, including changes not yet in the main file
    assert read(backup, "SELECT COUNT(*) FROM tracks") == [(4,)]
    assert read(backup, "PRAGMA user_version") == [(0,)]
    assert "music" in read(backup, "SELECT file_path FROM tracks WHERE id = 1")[0][0]
    assert migrate(old_database) is None


@pytest.mark.parametrize("damage", ["error", "lost rows", "broken links"])
def test_failed_upgrade_changes_nothing(old_database, monkeypatch, damage):
    def step(db):
        db.execute("ALTER TABLE tracks ADD COLUMN extra TEXT")
        if damage == "error":
            raise sqlite3.OperationalError("boom")
        if damage == "lost rows":
            db.execute("DELETE FROM transition_history")
        else:
            db.execute("UPDATE playlist_tracks SET track_id = 999")

    monkeypatch.setattr(migrations, "MIGRATIONS", [*MIGRATIONS, step])
    before = read(old_database, "SELECT * FROM tracks")
    with pytest.raises(MigrationError, match="left as it was"):
        migrate(old_database)
    assert read(old_database, "SELECT * FROM tracks") == before
    assert read(old_database, "PRAGMA user_version") == [(0,)]
    assert read(old_database, "SELECT track_id FROM playlist_tracks") == [(2,)]
    assert read(old_database, "SELECT COUNT(*) FROM transition_history") == [(1,)]


def test_library_in_use_is_not_upgraded(old_database):
    running = sqlite3.connect(old_database)
    running.execute("SELECT COUNT(*) FROM tracks").fetchone()
    with pytest.raises(MigrationError, match="Stop it, then start again"):
        migrate(old_database)
    assert read(old_database, "PRAGMA user_version") == [(0,)]
    assert not (old_database.parent / "backups").exists()
    running.close()
    assert migrate(old_database)


def test_only_one_server_uses_a_library(tmp_path):
    first = claim_library(tmp_path)
    script = f"from app.single_instance import claim_library; claim_library(__import__('pathlib').Path({str(tmp_path)!r}))"
    second = subprocess.run([sys.executable, "-c", script], capture_output=True, text=True)
    assert second.returncode != 0 and "already running" in second.stderr
    first.close()
    assert subprocess.run([sys.executable, "-c", script]).returncode == 0


def test_library_from_a_newer_app_is_left_alone(old_database):
    db = sqlite3.connect(old_database)
    db.execute("PRAGMA user_version = 99")
    db.close()
    with pytest.raises(MigrationError, match="newer version"):
        migrate(old_database)


def test_only_recent_backups_are_kept(old_database):
    for _ in range(migrations.BACKUPS_KEPT + 3):
        newest = migrations.backup_database(old_database, "v0")
    kept = list((old_database.parent / "backups").iterdir())
    assert len(kept) == migrations.BACKUPS_KEPT and newest in kept


def test_new_database_has_the_same_schema_as_an_upgraded_one(old_database):
    migrate(old_database)
    names = "SELECT name FROM sqlite_master WHERE type = 'index' AND name LIKE 'ix_playlist_tracks%' OR name LIKE 'ix_transition%'"
    upgraded = {row[0] for row in read(old_database, names)}
    with engine.connect() as fresh:
        created = {row[0] for row in fresh.exec_driver_sql(names)}
        assert fresh.exec_driver_sql("PRAGMA user_version").scalar() == len(MIGRATIONS)
        columns = {row[1] for row in fresh.exec_driver_sql("PRAGMA table_info(track_analyses)")}
    assert upgraded <= created
    assert "profile_version" in columns


def test_shortlist_ranks_by_tempo_key_and_energy():
    songs = [(120, "8B", 60), (120, "2B", 60), (60, "8A", 60), (90, "8B", 60), (None, None, None), (120, "8B", 5)]
    closeness = SongIndex(songs).closeness(120, "8B (C Maj)", 60)
    assert closest(closeness, 2).tolist() == [0, 2]
    assert closeness[0] == pytest.approx(1.0)
    assert closeness[1] < closeness[4] < closeness[0]
    assert closeness[5] < closeness[0] and np.all((closeness >= 0) & (closeness <= 1))
    assert closest(closeness, 99).tolist()[0] == 0
    assert SongIndex([]).closeness(120, "8B", 60).tolist() == []


def test_shuffle_keeps_every_song_once_and_stays_fast():
    rng = np.random.default_rng(1)
    songs = [
        {"id": i, "title": str(i), "bpm": float(rng.uniform(70, 160)), "musical_key": f"{rng.integers(1, 13)}A", "energy": 60.0}
        for i in range(800)
    ]
    started = time.perf_counter()
    order = [song["track_id"] for song in optimize_smart_shuffle(songs)]
    assert time.perf_counter() - started < 8
    assert sorted(order) == list(range(800))


@pytest.fixture
def big_library():
    rng = np.random.default_rng(2)
    prefix = uuid.uuid4().hex
    with SessionLocal() as db:
        db.add_all(
            Track(
                title=f"{prefix} {i}", file_path=f"{prefix}{i}.flac", format="flac", file_size=1, file_hash=f"{prefix}{i}",
                analysis=TrackAnalysis(
                    bpm=float(rng.uniform(70, 160)), musical_key="8B", energy=60.0,
                    beat_positions=json.dumps([0.5] * 2000), analysis_status=AnalysisStatus.COMPLETED,
                ),
            )
            for i in range(600)
        )
        db.commit()
    yield prefix
    with SessionLocal() as db:
        ids = [i for (i,) in db.query(Track.id).filter(Track.title.startswith(prefix))]
        db.query(TrackAnalysis).filter(TrackAnalysis.track_id.in_(ids)).delete()
        db.query(Track).filter(Track.id.in_(ids)).delete()
        db.commit()


def test_matches_are_found_quickly_in_a_big_library(big_library):
    first = client.get("/api/tracks", params={"search": big_library, "limit": 1}).json()
    assert first["total"] == 600
    song = first["tracks"][0]
    started = time.perf_counter()
    matches = client.get(f"/api/transitions/recommendations/{song['id']}?limit=20").json()
    assert time.perf_counter() - started < 3
    assert len(matches) == 20
    assert all(abs(m["bpm"] / song["bpm"] - 1) < 0.06 or abs(m["bpm"] / song["bpm"] - 1) > 0.4 for m in matches[:5])


def test_status_is_quiet_when_nothing_runs():
    analysis_queue.wait_until_idle()  # Songs that other tests have imported
    assert client.get("/api/status").json() == {
        "analyzing": 0,
        "scanning": None,
        "preparing": {"done": 0, "total": 0},
    }


def test_huge_uploads_are_turned_down_before_they_arrive():
    size = settings.max_file_size_bytes * 3
    res = client.post("/api/tracks/import", content=b"", headers={"content-length": str(size)})
    assert res.status_code == 413
    assert "50 MB" in res.json()["detail"]


def test_a_full_disk_is_explained(monkeypatch):
    def full(*args):
        raise OSError(errno.ENOSPC, "No space left on device")

    monkeypatch.setattr(tracks_route, "save_uploaded_file", full)
    res = client.post("/api/tracks/import", files={"file": ("a.wav", uuid.uuid4().bytes, "audio/wav")})
    assert (res.status_code, res.json()["detail"]) == (507, "The disk is full.")


def test_unexpected_errors_do_not_leak_details(monkeypatch):
    def broken(*args):
        raise RuntimeError("secret path C:/Users/me")

    monkeypatch.setattr(tracks_route, "build_track_response", broken)
    with SessionLocal() as db:
        uid = uuid.uuid4().hex
        db.add(Track(title=uid, file_path=uid, format="wav", file_size=1, file_hash=uid))
        db.commit()
    res = TestClient(app, raise_server_exceptions=False).get("/api/tracks", params={"search": uid})
    assert res.status_code == 500
    assert res.json() == {"detail": "Something went wrong on the server."}
    with SessionLocal() as db:
        db.query(Track).filter(Track.file_hash == uid).delete()
        db.commit()

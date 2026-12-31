"""Upgrades an existing database to the current schema, without losing anything.

SQLite keeps the schema version in ``PRAGMA user_version``. Before an upgrade the
database is backed up; the upgrade then runs in a single transaction, so it either
completes or leaves the database exactly as it was.

To change the schema: update the models, and append a function to ``MIGRATIONS``.
Never edit or reorder the ones that are there, as databases out there have run them.
"""

import logging
import sqlite3
from collections.abc import Callable
from datetime import datetime
from pathlib import Path

from app.config import settings

logger = logging.getLogger(__name__)

BACKUPS_KEPT = 5
SOLE_USE_WAIT_MS = 2000


class MigrationError(RuntimeError):
    """The database could not be upgraded, and was left as it was."""


def _columns(db: sqlite3.Connection, table: str) -> set[str]:
    return {row[1] for row in db.execute(f"PRAGMA table_info({table})")}


def _add_profile_version_and_indexes(db: sqlite3.Connection) -> None:
    """Record which analysis version a track has, and speed up common lookups."""
    if "profile_version" not in _columns(db, "track_analyses"):
        db.execute("ALTER TABLE track_analyses ADD COLUMN profile_version INTEGER")
    for name, target in {
        "ix_playlist_tracks_playlist_position": "playlist_tracks (playlist_id, position)",
        "ix_playlist_tracks_track_id": "playlist_tracks (track_id)",
        "ix_transition_history_created_at": "transition_history (created_at)",
        "ix_transition_history_from_track_id": "transition_history (from_track_id)",
        "ix_transition_history_to_track_id": "transition_history (to_track_id)",
    }.items():
        db.execute(f"CREATE INDEX IF NOT EXISTS {name} ON {target}")


def _store_file_names_instead_of_full_paths(db: sqlite3.Connection) -> None:
    """Keep songs playable when the project folder is moved.

    Files in the music folder are stored by name. A full path that no longer
    exists is repaired the same way if the music folder has a file of that name.
    """
    music = settings.music_storage_resolved
    for track_id, stored in db.execute("SELECT id, file_path FROM tracks").fetchall():
        path = Path(stored)
        if not path.is_absolute():
            continue
        inside = path.resolve().parent == music.resolve()
        moved = not path.exists() and (music / path.name).is_file()
        if inside or moved:
            db.execute("UPDATE tracks SET file_path = ? WHERE id = ?", (path.name, track_id))


def _add_cover_color(db: sqlite3.Connection) -> None:
    """Leave room for the main colour of each album cover."""
    if "cover_color" not in _columns(db, "tracks"):
        db.execute("ALTER TABLE tracks ADD COLUMN cover_color VARCHAR(7)")


def _add_missing(db: sqlite3.Connection) -> None:
    """Remember which of the user's own files can't be found. New tables are made by the ORM."""
    if "missing" not in _columns(db, "tracks"):
        db.execute("ALTER TABLE tracks ADD COLUMN missing BOOLEAN NOT NULL DEFAULT 0")


MIGRATIONS: list[Callable[[sqlite3.Connection], None]] = [
    _add_profile_version_and_indexes,
    _store_file_names_instead_of_full_paths,
    _add_cover_color,
    _add_missing,
]


def backup_database(database: Path, label: str) -> Path:
    """Copy a database to its ``backups`` folder and remove the oldest copies.

    Uses SQLite's own backup, as recent changes may still be in a separate file.
    """
    folder = database.parent / "backups"
    folder.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now().strftime("%Y%m%d-%H%M%S-%f")
    target = folder / f"{database.stem}-{stamp}-{label}{database.suffix}"
    source, copy = sqlite3.connect(database), sqlite3.connect(target)
    try:
        source.backup(copy)
    finally:
        copy.close()
        source.close()
    for old in sorted(folder.glob(f"{database.stem}-*{database.suffix}"))[:-BACKUPS_KEPT]:
        old.unlink(missing_ok=True)
    return target


def _row_counts(db: sqlite3.Connection) -> dict[str, int]:
    tables = db.execute("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
    return {name: db.execute(f'SELECT COUNT(*) FROM "{name}"').fetchone()[0] for (name,) in tables.fetchall()}


def _require_sole_use(db: sqlite3.Connection, database: Path) -> None:
    """Refuse to go on while another program has the database open.

    Releases before the server lock existed keep running when a newer copy is
    started, and cannot work with an upgraded database. Leaving WAL mode is only
    possible for the last connection; the app turns it back on when it connects.
    """
    if db.execute("PRAGMA journal_mode").fetchone()[0] != "wal":
        return
    db.execute(f"PRAGMA busy_timeout = {SOLE_USE_WAIT_MS}")
    try:
        alone = db.execute("PRAGMA journal_mode = DELETE").fetchone()[0] == "delete"
    except sqlite3.OperationalError:
        alone = False
    if not alone:
        raise MigrationError(
            f"{database} has to be upgraded, but another program is using it, probably a copy of "
            "AutoMix AI that is still running. Stop it, then start again. Nothing was changed."
        )


def migrate(database: Path) -> Path | None:
    """Bring a database up to date.

    Args:
        database: The SQLite file. If it does not exist or has no tables yet, it is
            left for the ORM to create, and marked as current by ``mark_current``.

    Returns:
        The backup made before upgrading, or None if there was nothing to do.

    Raises:
        MigrationError: If the upgrade failed, or a newer version of the app has
            already upgraded this database further.
    """
    if not database.exists():
        return None
    # Explicit transactions: by default the module commits before schema changes
    db = sqlite3.connect(database, isolation_level=None, timeout=30)
    try:
        version = db.execute("PRAGMA user_version").fetchone()[0]
        has_library = db.execute("SELECT 1 FROM sqlite_master WHERE name = 'tracks'").fetchone()
        if not has_library or version == len(MIGRATIONS):
            return None
        if version > len(MIGRATIONS):
            raise MigrationError(
                f"{database} was upgraded by a newer version of AutoMix AI. Update the app, "
                f"or restore an earlier copy from {database.parent / 'backups'}."
            )

        _require_sole_use(db, database)
        backup = backup_database(database, f"v{version}")
        logger.info("Upgrading the database from version %d to %d. Backup: %s", version, len(MIGRATIONS), backup)
        db.execute("BEGIN IMMEDIATE")
        try:
            before = _row_counts(db)
            for migration in MIGRATIONS[version:]:
                migration(db)
            if _row_counts(db) != before:
                raise MigrationError("the number of rows changed")
            if db.execute("PRAGMA foreign_key_check").fetchone():
                raise MigrationError("some rows lost what they refer to")
            db.execute(f"PRAGMA user_version = {len(MIGRATIONS)}")
            db.execute("COMMIT")
        except Exception as exc:
            db.execute("ROLLBACK")
            raise MigrationError(
                f"The database could not be upgraded and was left as it was: {exc}. A copy is at {backup}."
            ) from exc
        return backup
    finally:
        db.close()


def mark_current(database: Path) -> None:
    """Record that a database was created with the current schema."""
    db = sqlite3.connect(database)
    try:
        if db.execute("PRAGMA user_version").fetchone()[0] == 0:
            db.execute(f"PRAGMA user_version = {len(MIGRATIONS)}")
    finally:
        db.close()

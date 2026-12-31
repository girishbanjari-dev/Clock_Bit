"""Plays songs from where they are on the computer, without copying them.

A library song is stored either as a copy in AutoMix's own storage (``file_path`` is a
file name) or where the user keeps it (``file_path`` is a full path). Files outside the
storage are only ever read: nothing here moves, changes or deletes them.
"""

import logging
import os
import threading
from collections.abc import Iterable, Iterator
from dataclasses import dataclass
from pathlib import Path

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import settings
from app.database.connection import SessionLocal
from app.database.models import AnalysisStatus, LocalFile, MusicFolder, Track, TrackAnalysis
from app.services import analysis_queue
from app.services.cover_service import delete_covers, store_cover
from app.services.track_service import (
    compute_file_hash,
    delete_track_caches,
    delete_track_file,
    extract_audio_metadata,
)

logger = logging.getLogger(__name__)

# Songs are analyzed in memory, and an hour-long recording would take gigabytes
LONGEST_SONG_MINUTES = 20
# Music in formats that can't be played or analyzed, mentioned so that nobody wonders
UNSUPPORTED = {".m4a", ".aac", ".ogg", ".opus", ".wma", ".aiff", ".aif", ".alac", ".ape"}
# Full of sounds that are not songs, for those who add a whole drive
SKIPPED_FOLDERS = {
    "windows", "program files", "program files (x86)", "programdata", "appdata",
    "system volume information", "node_modules",
}


@dataclass
class ScanProgress:
    """How far the search through the music folders is, and what it has found."""

    running: bool = False
    done: int = 0
    total: int = 0
    added: int = 0
    # Songs that used to be played from a copy
    linked: int = 0
    unsupported: int = 0
    unreadable: int = 0
    too_long: int = 0


progress = ScanProgress()
_lock = threading.Lock()
_worker: threading.Thread | None = None
_again = False
_stop = threading.Event()


class FolderError(ValueError):
    """A folder that can't be added, with the reason for the user."""


# ── Folders ──────────────────────────────────────────────────────────────────


def _is_storage(path: Path) -> bool:
    return path == settings.music_storage_resolved or path.is_relative_to(settings.music_storage_resolved)


def add_folder(db: Session, path: str) -> MusicFolder:
    """Add a folder whose songs belong to the library, and start looking through it.

    Raises:
        FolderError: If it does not exist, or is already covered.
    """
    text = path.strip().strip('"')
    if not text or not Path(text).is_absolute():
        raise FolderError("Enter the full path of a folder, such as D:\\Music.")
    try:
        folder = Path(text).resolve()
        exists = folder.is_dir()
    except OSError:
        exists = False
    if not exists:
        raise FolderError(f"There is no folder at {text}.")
    if _is_storage(folder):
        raise FolderError("This is where AutoMix keeps its own copies. Choose the folder your music is in.")
    for other in db.query(MusicFolder).all():
        if folder.is_relative_to(other.path):
            raise FolderError(f"{folder} is already part of your library.")
        if Path(other.path).is_relative_to(folder):
            db.delete(other)  # The new one includes it
    added = MusicFolder(path=str(folder))
    db.add(added)
    # Adding a folder again brings back songs that were taken out of the library
    for file in db.query(LocalFile).filter(LocalFile.hidden).all():
        if Path(file.path).is_relative_to(folder):
            file.hidden = False
    db.commit()
    db.refresh(added)
    request_scan()
    return added


def add_files(db: Session, paths: Iterable[str]) -> None:
    """Add single songs from anywhere on the computer, and start reading them."""
    for text in paths:
        path = Path(text)
        if not path.is_absolute() or not path.is_file() or not _is_song(path) or _is_storage(path.resolve()):
            raise FolderError(f"{path.name} can't be added. AutoMix plays {_formats()} files.")
        path = path.resolve()
        file = db.get(LocalFile, str(path)) or LocalFile(path=str(path), size=-1, mtime=0.0, file_hash="")
        file.hidden, file.added_alone = False, True
        db.add(file)
    db.commit()
    request_scan()


def remove_folder(db: Session, folder: MusicFolder) -> int:
    """Take a folder and its songs out of the library. The files stay as they are.

    Songs that AutoMix still has a copy of go back to that copy.

    Returns:
        The number of songs that left the library.
    """
    root = folder.path
    db.delete(folder)
    db.flush()
    others = [other.path for other in db.query(MusicFolder).all()]

    def belongs(path: str) -> bool:
        return Path(path).is_relative_to(root) and not any(Path(path).is_relative_to(o) for o in others)

    removed = 0
    for track in db.query(Track).all():
        if track.linked and belongs(track.file_path):
            if track.copy_path.is_file():
                track.file_path, track.missing = track.source_key, False
            else:
                remove_track(db, track, hide=False)
                removed += 1
    for file in db.query(LocalFile).all():
        if belongs(file.path):
            db.delete(file)
    db.commit()
    return removed


def remove_track(db: Session, track: Track, hide: bool = True) -> None:
    """Take a song out of the library, and delete what AutoMix has stored about it.

    Args:
        db: Database session.
        track: The song. If it is played from the user's own file, that file stays.
        hide: Whether to remember that the file is not wanted, or the next scan
            would bring it back.
    """
    track_id, key, copy = track.id, track.source_key, track.copy_path
    if track.linked and hide:
        # Including the same song in other places, or that would take over
        db.query(LocalFile).filter(LocalFile.file_hash == track.file_hash).update({LocalFile.hidden: True})
    db.delete(track)
    db.commit()
    # The database first. Windows refuses to delete a file that is still being streamed;
    # that leaves an orphaned file, not a broken library entry.
    try:
        delete_covers(key)
        delete_track_file(copy)
        delete_track_caches(track_id)
    except OSError as exc:
        logger.warning("Could not remove files for deleted track %d: %s", track_id, exc)


def may_play(db: Session, path: Path) -> bool:
    """Whether a file is AutoMix's own, or one the user has added."""
    return _is_storage(path) or db.get(LocalFile, str(path)) is not None


# ── Copies that are no longer needed ─────────────────────────────────────────


def _unchanged(file: LocalFile | None, path: Path) -> bool:
    try:
        now = path.stat()
    except OSError:
        return False
    return file is not None and file.size == now.st_size and file.mtime == now.st_mtime


def spare_copies(db: Session) -> list[Path]:
    """Copies of songs that are now played from the user's own, identical file."""
    spare = []
    for track in db.query(Track).filter(Track.missing.is_(False)).all():
        if not track.linked or not track.copy_path.is_file():
            continue
        original = db.get(LocalFile, track.file_path)
        if original and original.file_hash == track.file_hash and _unchanged(original, track.audio_path):
            spare.append(track.copy_path)
    return spare


def delete_spare_copies(db: Session) -> tuple[int, int]:
    """Delete the copies that are not needed any more.

    Returns:
        How many were deleted, and the space that freed in bytes.
    """
    count = freed = 0
    for copy in spare_copies(db):
        size = copy.stat().st_size
        try:
            if delete_track_file(copy):
                count, freed = count + 1, freed + size
        except OSError as exc:  # Playing right now; it stays on the list
            logger.warning("Could not delete the copy %s: %s", copy.name, exc)
    return count, freed


# ── Scanning ─────────────────────────────────────────────────────────────────


def _formats() -> str:
    names = [ext.upper() for ext in settings.ALLOWED_EXTENSIONS]
    return f"{', '.join(names[:-1])} and {names[-1]}"


def _is_song(path: Path) -> bool:
    return path.suffix.lower().lstrip(".") in settings.ALLOWED_EXTENSIONS


def _walk(root: Path) -> Iterator[Path]:
    """Every song in a folder. Folders that can't be read are passed over."""
    for folder, subfolders, names in os.walk(root):
        subfolders[:] = sorted(
            name
            for name in subfolders
            if not name.startswith((".", "$"))
            and name.lower() not in SKIPPED_FOLDERS
            and not _is_storage(Path(folder, name))
        )
        for name in sorted(names):
            path = Path(folder, name)
            # Names that start with "._" are leftovers of macOS, not music
            if name.startswith("._"):
                continue
            if _is_song(path):
                yield path
            elif path.suffix.lower() in UNSUPPORTED:
                progress.unsupported += 1


def _describe(track: Track, path: Path, file: LocalFile) -> bool:
    """Fill in a song from its file. Returns False if it can't be used."""
    meta = extract_audio_metadata(path, path.name)
    if not meta["duration"]:
        progress.unreadable += 1
        return False
    if meta["duration"] > LONGEST_SONG_MINUTES * 60:
        progress.too_long += 1
        return False
    track.title, track.artist, track.album = meta["title"], meta["artist"], meta["album"]
    track.duration = meta["duration"]
    track.format = path.suffix.lower().lstrip(".")
    track.file_size, track.file_hash = file.size, file.file_hash
    track.cover_color = store_cover(path, track.source_key)
    return True


def _read_file(db: Session, path: Path) -> None:
    """Bring the library up to date with one file."""
    stat = path.stat()
    file = db.get(LocalFile, str(path))
    if not _unchanged(file, path):
        with open(path, "rb") as audio:
            file_hash = compute_file_hash(audio)
        if not file:
            file = LocalFile(path=str(path))
            db.add(file)
        file.size, file.mtime, file.file_hash = stat.st_size, stat.st_mtime, file_hash
    if file.hidden:
        db.commit()
        return

    here = db.query(Track).filter(Track.file_path == str(path)).first()
    same = db.query(Track).filter(Track.file_hash == file.file_hash).first()
    if here and here is same:
        here.missing = False
    elif here:
        # The file was changed, for instance by editing its tags
        if not same:
            old_key = here.source_key
            if _describe(here, path, file):
                here.missing = False
                here.analysis = here.analysis or TrackAnalysis()
                here.analysis.analysis_status = AnalysisStatus.PENDING
                db.commit()
                delete_covers(old_key)
                delete_track_caches(here.id)
                analysis_queue.submit(here.id)
    elif same:
        if not same.linked:
            same.file_path, same.missing = str(path), False
            progress.linked += 1
        elif not same.audio_path.is_file():
            same.file_path, same.missing = str(path), False  # Moved or renamed
    else:
        track = Track(file_path=str(path), analysis=TrackAnalysis(analysis_status=AnalysisStatus.PENDING))
        if _describe(track, path, file):
            db.add(track)
            db.commit()
            progress.added += 1
            analysis_queue.submit(track.id)
    db.commit()


def _find_missing(db: Session) -> None:
    """Mark songs whose file is gone, or on a drive that is not connected."""
    for track in db.query(Track).all():
        if not track.linked:
            continue
        missing = not track.audio_path.is_file()
        if missing and track.copy_path.is_file():
            track.file_path, missing = track.source_key, False
        track.missing = missing
    db.commit()


def scan(db: Session) -> None:
    """Look through every folder for new, changed, moved and missing songs."""
    roots = [Path(folder.path) for folder in db.query(MusicFolder).all()]
    alone = [Path(file.path) for file in db.query(LocalFile).filter(LocalFile.added_alone).all()]
    songs = dict.fromkeys(path for root in roots for path in _walk(root))
    songs.update(dict.fromkeys(path for path in alone if path.is_file()))
    progress.total = len(songs)
    for path in songs:
        if _stop.is_set():
            return
        try:
            _read_file(db, path)
        except IntegrityError:
            db.rollback()  # Imported by hand at the same moment
        except OSError as exc:
            db.rollback()
            progress.unreadable += 1
            logger.warning("Could not read %s: %s", path, exc)
        except Exception:
            db.rollback()
            progress.unreadable += 1
            logger.exception("Could not add %s", path)
        progress.done += 1
    _find_missing(db)


def _work() -> None:
    global _worker, _again
    while True:
        try:
            with SessionLocal() as db:
                scan(db)
        except Exception:
            logger.exception("Looking through the music folders stopped early")
        with _lock:
            if _again and not _stop.is_set():
                _again = False
                _reset_progress()
                continue
            progress.running = False
            _worker = None
            return


def _reset_progress() -> None:
    for name, value in vars(ScanProgress(running=True)).items():
        setattr(progress, name, value)


def request_scan() -> None:
    """Look through the folders in the background, again if that is happening already."""
    global _worker, _again
    with _lock:
        if _worker:
            _again = True
            return
        _stop.clear()
        _reset_progress()
        _worker = threading.Thread(target=_work, name="music-folders", daemon=True)
        _worker.start()


def stop_scanning() -> None:
    """End a running scan soon. It carries on where it was at the next start."""
    _stop.set()


def wait_until_idle() -> None:
    """Block until a running scan has finished."""
    while worker := _worker:
        worker.join()

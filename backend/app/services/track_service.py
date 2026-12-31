"""Track business logic service."""

import hashlib
import logging
import shutil
import uuid
from pathlib import Path
from typing import BinaryIO

import soundfile as sf
from tinytag import TinyTag

from app.config import settings

logger = logging.getLogger(__name__)


def compute_file_hash(file: BinaryIO) -> str:
    """Compute SHA-256 hash of an uploaded file.

    The file position is reset to the beginning after hashing.

    Args:
        file: The uploaded file's contents.

    Returns:
        Hexadecimal SHA-256 hash string.
    """
    sha256 = hashlib.sha256()
    file.seek(0)
    while chunk := file.read(1024 * 1024):
        sha256.update(chunk)
    file.seek(0)
    return sha256.hexdigest()


def validate_file_extension(filename: str) -> str:
    """Validate that the file has an allowed audio extension.

    Args:
        filename: Original filename from the upload.

    Returns:
        The lowercased file extension (without the dot).

    Raises:
        ValueError: If the extension is not in the allowed list.
    """
    ext = Path(filename).suffix.lower().lstrip(".")
    if ext not in settings.ALLOWED_EXTENSIONS:
        raise ValueError(
            f"Unsupported file format '.{ext}'. Allowed: {', '.join(settings.ALLOWED_EXTENSIONS)}"
        )
    return ext


def validate_file_size(file_size: int) -> None:
    """Validate that the file does not exceed the maximum allowed size.

    Args:
        file_size: Size of the file in bytes.

    Raises:
        ValueError: If the file exceeds the maximum allowed size.
    """
    if file_size > settings.max_file_size_bytes:
        raise ValueError(
            f"File size ({file_size / (1024 * 1024):.1f} MB) exceeds "
            f"maximum allowed size ({settings.MAX_FILE_SIZE_MB} MB)."
        )


def save_uploaded_file(file: BinaryIO, file_hash: str, extension: str) -> Path:
    """Save an uploaded file to the music storage directory.

    The file is saved using its hash as the filename to prevent duplicates
    at the filesystem level.

    Args:
        file: The uploaded file's contents.
        file_hash: SHA-256 hash used as the filename.
        extension: File extension (without dot).

    Returns:
        Path to the saved file.
    """
    storage_dir = settings.music_storage_resolved
    storage_dir.mkdir(parents=True, exist_ok=True)

    dest = storage_dir / f"{file_hash}.{extension}"
    file.seek(0)

    # Written under a temporary name, so an interrupted upload never looks complete
    partial = dest.with_name(f"{dest.name}.{uuid.uuid4().hex}.part")
    try:
        with open(partial, "wb") as buffer:
            shutil.copyfileobj(file, buffer, 1024 * 1024)
        try:
            partial.replace(dest)
        except PermissionError:
            # Windows won't replace a file in use. The name is the hash of the
            # contents, so a complete file already there is the same one.
            if not dest.is_file() or dest.stat().st_size != partial.stat().st_size:
                raise
    finally:
        partial.unlink(missing_ok=True)

    return dest


def extract_title_from_filename(filename: str) -> str:
    """Extract a human-readable title from a filename.

    Removes the extension and replaces common separators with spaces.

    Args:
        filename: Original filename.

    Returns:
        Cleaned-up title string.
    """
    stem = Path(filename).stem
    # Replace common separators with spaces
    for sep in ["_", "-", "."]:
        stem = stem.replace(sep, " ")
    return stem.strip().title()


def is_inside_music_storage(path: Path) -> bool:
    """Whether a file lies in the managed music folder, not merely beside it."""
    return path.resolve().is_relative_to(settings.music_storage_resolved)


def delete_track_file(file_path: Path | str) -> bool:
    """Delete a track's audio file from storage safely.

    Verifies the file path is contained within the managed storage directory.

    Args:
        file_path: Path to the audio file.

    Returns:
        True if the file was deleted, False if it was not found or outside storage.
    """
    path = Path(file_path).resolve()
    if not is_inside_music_storage(path):
        logger.warning("Refusing to delete file outside music storage: %s", file_path)
        return False

    if path.exists():
        path.unlink()
        return True
    return False


def delete_track_caches(track_id: int) -> None:
    """Remove cached waveform and analysis files for a deleted track.

    SQLite reuses freed IDs, so a stale cache would be served for a later import.
    """
    for directory in (settings.waveform_path_resolved, settings.analysis_path_resolved):
        (directory / f"{track_id}.json").unlink(missing_ok=True)
    (settings.analysis_path_resolved / f"{track_id}.mix.json").unlink(missing_ok=True)
    (settings.waveform_path_resolved / f"{track_id}.deck.json").unlink(missing_ok=True)


def extract_audio_metadata(file_path: Path, original_filename: str) -> dict:
    """Extract audio metadata (title, artist, album, duration) from an audio file.

    Uses TinyTag to read embedded ID3/Vorbis tags and SoundFile as fallback
    for accurate duration calculation.

    Args:
        file_path: Path to the audio file on disk.
        original_filename: Original filename uploaded by the user.

    Returns:
        Dict with keys: title, artist, album, duration (in seconds).
    """
    fallback_title = extract_title_from_filename(original_filename)
    metadata = {
        "title": fallback_title,
        "artist": None,
        "album": None,
        "duration": None,
    }

    # Attempt to read embedded audio tags via TinyTag
    try:
        tag = TinyTag.get(str(file_path))
        if tag.title and tag.title.strip():
            metadata["title"] = tag.title.strip()
        if tag.artist and tag.artist.strip():
            metadata["artist"] = tag.artist.strip()
        if tag.album and tag.album.strip():
            metadata["album"] = tag.album.strip()
        if tag.duration and tag.duration > 0:
            metadata["duration"] = round(tag.duration, 2)
    except Exception as exc:
        logger.warning("TinyTag could not parse metadata for %s: %s", file_path, exc)

    # Fallback to soundfile for duration if not yet populated
    if metadata["duration"] is None or metadata["duration"] <= 0:
        try:
            info = sf.info(str(file_path))
            if info.duration and info.duration > 0:
                metadata["duration"] = round(info.duration, 2)
        except Exception as exc:
            logger.warning("Soundfile could not read duration for %s: %s", file_path, exc)

    return metadata

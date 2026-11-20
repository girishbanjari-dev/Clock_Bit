"""Track business logic service."""

import hashlib
import shutil
from pathlib import Path

from fastapi import UploadFile

from app.config import settings


async def compute_file_hash(file: UploadFile) -> str:
    """Compute SHA-256 hash of an uploaded file.

    The file position is reset to the beginning after hashing.

    Args:
        file: The uploaded file object.

    Returns:
        Hexadecimal SHA-256 hash string.
    """
    sha256 = hashlib.sha256()
    await file.seek(0)
    while chunk := await file.read(8192):
        sha256.update(chunk)
    await file.seek(0)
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


async def save_uploaded_file(file: UploadFile, file_hash: str, extension: str) -> Path:
    """Save an uploaded file to the music storage directory.

    The file is saved using its hash as the filename to prevent duplicates
    at the filesystem level.

    Args:
        file: The uploaded file object.
        file_hash: SHA-256 hash used as the filename.
        extension: File extension (without dot).

    Returns:
        Path to the saved file.
    """
    storage_dir = settings.music_storage_resolved
    storage_dir.mkdir(parents=True, exist_ok=True)

    dest = storage_dir / f"{file_hash}.{extension}"
    await file.seek(0)

    with open(dest, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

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


def delete_track_file(file_path: str) -> bool:
    """Delete a track's audio file from storage.

    Args:
        file_path: Path to the audio file.

    Returns:
        True if the file was deleted, False if it was not found.
    """
    path = Path(file_path)
    if path.exists():
        path.unlink()
        return True
    return False

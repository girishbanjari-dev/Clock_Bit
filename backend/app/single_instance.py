"""Makes sure only one copy of the server uses a library at a time.

A second copy would upgrade the database under the first, and give up on analyses
that the first is still running, before noticing that the port is taken.
"""

import os
from pathlib import Path
from typing import IO


class AlreadyRunningError(RuntimeError):
    """Another copy of the server is using this library."""


def claim_library(folder: Path) -> IO[bytes]:
    """Lock a library for this process.

    The system releases the lock when the process ends, however it ends.

    Args:
        folder: Folder that identifies the library, where the lock file is kept.

    Returns:
        The open lock file. Close it to release the library.

    Raises:
        AlreadyRunningError: If another process holds the lock.
    """
    folder.mkdir(parents=True, exist_ok=True)
    lock = open(folder / "server.lock", "a+b")
    try:
        lock.seek(0)
        if os.name == "nt":
            import msvcrt

            msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
        else:
            import fcntl

            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError as exc:
        lock.close()
        raise AlreadyRunningError(
            "AutoMix AI is already running with this library. Stop the other copy first "
            "(Ctrl+C in its terminal), then start again."
        ) from exc
    return lock

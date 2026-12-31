"""Isolate the test suite from the real music library.

The settings are read once at import time, so storage has to be redirected here,
before any test module imports ``app``.
"""

import os
import shutil
import tempfile
from pathlib import Path

import pytest

_storage = Path(tempfile.mkdtemp(prefix="automix-tests-"))
os.environ["AUTOMIX_DATABASE_URL"] = f"sqlite:///{(_storage / 'test.db').as_posix()}"
os.environ["AUTOMIX_MUSIC_STORAGE_PATH"] = str(_storage / "music")
os.environ["AUTOMIX_WAVEFORM_PATH"] = str(_storage / "waveforms")
os.environ["AUTOMIX_COVER_PATH"] = str(_storage / "covers")
os.environ["AUTOMIX_ANALYSIS_PATH"] = str(_storage / "analysis")
# Numba saves compiled code for later runs. Two processes writing it at once can damage
# it, which would crash the app itself from then on, so the tests keep their own.
os.environ["NUMBA_CACHE_DIR"] = str(_storage / "numba")


@pytest.fixture(scope="session", autouse=True)
def isolated_storage():
    """Create the schema in temporary storage and remove it afterwards."""
    from app.database.connection import engine, init_db

    init_db()
    yield _storage
    engine.dispose()
    shutil.rmtree(_storage, ignore_errors=True)

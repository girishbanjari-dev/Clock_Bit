"""AutoMix AI — FastAPI application entry point."""

from contextlib import asynccontextmanager
from pathlib import Path
from typing import AsyncGenerator

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from app.config import settings
from app.database.connection import database_file, engine, init_db, recover_interrupted_analyses
from app.logging_config import configure_logging
from app.services import analysis_queue, folder_service
from app.services.mix_profile_service import start_library_preparation
from app.single_instance import claim_library


# Room for everything a form upload contains besides the file
UPLOAD_OVERHEAD_BYTES = 1024 * 1024


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    """Application lifespan handler.

    Initializes the database and ensures storage directories exist on startup.

    Args:
        app: The FastAPI application instance.
    """
    # Ensure storage directories exist
    for dir_path in [
        settings.music_storage_resolved,
        settings.waveform_path_resolved,
        settings.analysis_path_resolved,
    ]:
        dir_path.mkdir(parents=True, exist_ok=True)

    # Before anything touches the library
    library_lock = claim_library(database_file.parent) if database_file else None

    # Upgrade the database, or create a new one
    init_db()
    for track_id in recover_interrupted_analyses():
        analysis_queue.submit(track_id)
    stop_preparation = start_library_preparation()
    folder_service.request_scan()

    yield

    stop_preparation.set()
    folder_service.stop_scanning()
    folder_service.wait_until_idle()
    # Closing the last connection merges recent changes into the database file
    engine.dispose()
    if library_lock:
        library_lock.close()


configure_logging(settings.DEBUG)

app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    description="Intelligent Music Mixing & DJ-Style Playback Platform — API",
    lifespan=lifespan,
)

# ---------------------------------------------------------------------------
# CORS
# ---------------------------------------------------------------------------
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)



# ---------------------------------------------------------------------------
# Errors
# ---------------------------------------------------------------------------
@app.exception_handler(Exception)
async def unexpected_error(request: Request, exc: Exception) -> JSONResponse:
    """Answer in the same form as every other error, without exposing details.

    The server logs the full error itself.
    """
    return JSONResponse(status_code=500, content={"detail": "Something went wrong on the server."})


@app.middleware("http")
async def reject_oversized_uploads(request: Request, call_next):
    """Turn uploads down before receiving them, if they say they are too big."""
    length = request.headers.get("content-length", "")
    if length.isdigit() and int(length) > settings.max_file_size_bytes + UPLOAD_OVERHEAD_BYTES:
        return JSONResponse(
            status_code=413,
            content={"detail": f"Files can be at most {settings.MAX_FILE_SIZE_MB} MB."},
        )
    return await call_next(request)


# ---------------------------------------------------------------------------
# Routers
# ---------------------------------------------------------------------------
from app.api.routes.health import router as health_router  # noqa: E402
from app.api.routes.tracks import router as tracks_router  # noqa: E402
from app.api.routes.playlists import router as playlists_router  # noqa: E402
from app.api.routes.analysis import router as analysis_router  # noqa: E402
from app.api.routes.transitions import router as transitions_router  # noqa: E402
from app.api.routes.lyrics import router as lyrics_router  # noqa: E402
from app.api.routes.folders import router as folders_router  # noqa: E402

app.include_router(health_router)
app.include_router(tracks_router)
app.include_router(playlists_router)
app.include_router(analysis_router)
app.include_router(transitions_router)
app.include_router(lyrics_router)
app.include_router(folders_router)

# ---------------------------------------------------------------------------
# Static files — serve stored music for frontend streaming
# ---------------------------------------------------------------------------
music_dir = settings.music_storage_resolved
music_dir.mkdir(parents=True, exist_ok=True)
app.mount("/static/music", StaticFiles(directory=str(music_dir)), name="music")


# ---------------------------------------------------------------------------
# Root
# ---------------------------------------------------------------------------
@app.get("/")
async def root() -> dict:
    """Return basic application information.

    Returns:
        dict with app name, version, and documentation URL.
    """
    return {
        "app": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "docs": "/docs",
        "health": "/api/health",
    }

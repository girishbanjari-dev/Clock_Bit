"""AutoMix AI — FastAPI application entry point."""

import os
from contextlib import asynccontextmanager
from pathlib import Path
from typing import AsyncGenerator

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.config import settings
from app.database.connection import init_db, recover_interrupted_analyses
from app.services import analysis_queue
from app.services.mix_profile_service import start_library_preparation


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

    # Initialize database tables
    init_db()
    for track_id in recover_interrupted_analyses():
        analysis_queue.submit(track_id)
    stop_preparation = start_library_preparation()

    yield

    stop_preparation.set()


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
# Routers
# ---------------------------------------------------------------------------
from app.api.routes.health import router as health_router  # noqa: E402
from app.api.routes.tracks import router as tracks_router  # noqa: E402
from app.api.routes.playlists import router as playlists_router  # noqa: E402
from app.api.routes.analysis import router as analysis_router  # noqa: E402
from app.api.routes.transitions import router as transitions_router  # noqa: E402
from app.api.routes.lyrics import router as lyrics_router  # noqa: E402

app.include_router(health_router)
app.include_router(tracks_router)
app.include_router(playlists_router)
app.include_router(analysis_router)
app.include_router(transitions_router)
app.include_router(lyrics_router)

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

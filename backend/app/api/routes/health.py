"""Health check endpoint."""

from datetime import datetime, timezone

from fastapi import APIRouter

from app.config import settings
from app.services import analysis_queue
from app.services.mix_profile_service import progress

router = APIRouter(prefix="/api", tags=["health"])


@router.get("/health")
async def health_check() -> dict:
    """Return application health status.

    Returns:
        dict with status, version, and current UTC timestamp.
    """
    return {
        "status": "healthy",
        "version": settings.APP_VERSION,
        "app_name": settings.APP_NAME,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


@router.get("/status")
def background_status() -> dict:
    """Return how much background work is left.

    Returns:
        dict with the number of imported songs still to be analyzed, and how far the
        upgrade of older songs has come (both numbers are 0 when there is none).
    """
    return {
        "analyzing": analysis_queue.songs_left(),
        "preparing": {"done": progress.done, "total": progress.total},
    }

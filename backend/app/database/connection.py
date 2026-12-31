"""Database connection setup using SQLAlchemy."""

from pathlib import Path

from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from app.config import settings


# Resolve the database path relative to backend/ directory
_db_url = settings.DATABASE_URL
# The SQLite file, or None for another kind of database
database_file: Path | None = None
if _db_url.startswith("sqlite:///"):
    _relative = _db_url.replace("sqlite:///", "")
    _resolved = (Path(__file__).parent.parent.parent / _relative).resolve()
    _resolved.parent.mkdir(parents=True, exist_ok=True)
    _db_url = f"sqlite:///{_resolved}"
    database_file = _resolved

engine = create_engine(
    _db_url,
    connect_args={"check_same_thread": False},  # Required for SQLite
    echo=settings.DEBUG,
)


# Enable WAL mode and foreign keys for SQLite
@event.listens_for(engine, "connect")
def _set_sqlite_pragma(dbapi_connection, connection_record) -> None:  # type: ignore[no-untyped-def]
    """Enable foreign keys and WAL journal mode for SQLite connections."""
    cursor = dbapi_connection.cursor()
    cursor.execute("PRAGMA journal_mode=WAL;")
    cursor.execute("PRAGMA foreign_keys=ON;")
    # Wait for the other writer instead of failing at once
    cursor.execute("PRAGMA busy_timeout=10000;")
    # Safe with WAL, and spares a disk flush on every small write
    cursor.execute("PRAGMA synchronous=NORMAL;")
    cursor.close()


SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


class Base(DeclarativeBase):
    """Declarative base for all ORM models."""

    pass


def get_db():
    """Yield a database session and ensure it is closed after use.

    Yields:
        Session: A SQLAlchemy database session.
    """
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db() -> None:
    """Upgrade an existing database, or create a new one."""
    import app.database.models  # noqa: F401 — ensure models are registered
    from app.database.migrations import mark_current, migrate

    if database_file:
        migrate(database_file)
    Base.metadata.create_all(bind=engine)
    if database_file:
        mark_current(database_file)


def recover_interrupted_analyses() -> list[int]:
    """Sort out analyses cut off by a shutdown.

    The one that was running is marked as failed, in case the song itself brought
    the app down; it can still be queued again by hand.

    Returns:
        IDs of the tracks that were still waiting, to be queued again.
    """
    from app.database.models import AnalysisStatus, TrackAnalysis

    with SessionLocal() as db:
        db.query(TrackAnalysis).filter(TrackAnalysis.analysis_status == AnalysisStatus.PROCESSING).update(
            {TrackAnalysis.analysis_status: AnalysisStatus.FAILED}, synchronize_session=False
        )
        db.commit()
        waiting = db.query(TrackAnalysis.track_id).filter(
            TrackAnalysis.analysis_status == AnalysisStatus.PENDING
        )
        return [track_id for (track_id,) in waiting.order_by(TrackAnalysis.track_id)]

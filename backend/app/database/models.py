"""SQLAlchemy ORM models for AutoMix AI."""

import enum
from datetime import datetime, timezone
from pathlib import Path

from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Enum,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
)
from sqlalchemy.orm import relationship

from app.config import settings
from app.database.connection import Base


def _utcnow() -> datetime:
    """Return the current UTC datetime."""
    return datetime.now(timezone.utc)


class AnalysisStatus(str, enum.Enum):
    """Status of a track's audio analysis."""

    PENDING = "pending"
    PROCESSING = "processing"
    COMPLETED = "completed"
    FAILED = "failed"


class Track(Base):
    """Represents an imported music track."""

    __tablename__ = "tracks"

    id: int = Column(Integer, primary_key=True, index=True, autoincrement=True)
    title: str = Column(String(500), nullable=False, index=True)
    artist: str = Column(String(500), nullable=True, index=True)
    album: str = Column(String(500), nullable=True)
    # The name of a file in the music folder, or a full path to one elsewhere
    file_path: str = Column(String(1000), nullable=False, unique=True)
    duration: float = Column(Float, nullable=True)
    format: str = Column(String(10), nullable=False)
    file_size: int = Column(Integer, nullable=False)
    # Main colour of the album cover as #rrggbb; empty if there is none, null if not looked for yet
    cover_color: str = Column(String(7), nullable=True)
    file_hash: str = Column(String(64), nullable=False, unique=True, index=True)
    # The user's own file is gone, or on a drive that is not connected
    missing: bool = Column(Boolean, default=False, server_default="0", nullable=False)
    created_at: datetime = Column(DateTime, default=_utcnow, nullable=False)
    updated_at: datetime = Column(DateTime, default=_utcnow, onupdate=_utcnow, nullable=False)

    # Relationships
    analysis = relationship("TrackAnalysis", back_populates="track", uselist=False, cascade="all, delete-orphan")
    lyrics = relationship("TrackLyric", back_populates="track", uselist=False, cascade="all, delete-orphan")
    playlist_entries = relationship("PlaylistTrack", back_populates="track", cascade="all, delete-orphan")
    transitions_from = relationship(
        "TransitionHistory", foreign_keys="TransitionHistory.from_track_id", back_populates="from_track", cascade="all, delete-orphan"
    )
    transitions_to = relationship(
        "TransitionHistory", foreign_keys="TransitionHistory.to_track_id", back_populates="to_track", cascade="all, delete-orphan"
    )

    @property
    def audio_path(self) -> Path:
        """Where the audio file is on this machine."""
        return settings.music_storage_resolved / self.file_path

    @property
    def linked(self) -> bool:
        """Whether the song is played from the user's own file instead of a copy."""
        path = Path(self.file_path)
        return path.is_absolute() and not path.is_relative_to(settings.music_storage_resolved)

    @property
    def source_key(self) -> str:
        """Names the contents of the file, wherever it is. Caches and copies go by it."""
        return f"{self.file_hash}.{self.format}"

    @property
    def copy_path(self) -> Path:
        """Where AutoMix's own copy is, if there is one."""
        return settings.music_storage_resolved / self.source_key if self.linked else self.audio_path

    def __repr__(self) -> str:
        return f"<Track(id={self.id}, title='{self.title}', artist='{self.artist}')>"


class MusicFolder(Base):
    """A folder on the user's computer whose songs belong to the library."""

    __tablename__ = "music_folders"

    id: int = Column(Integer, primary_key=True, autoincrement=True)
    path: str = Column(String(1000), nullable=False, unique=True)
    created_at: datetime = Column(DateTime, default=_utcnow, nullable=False)

    @property
    def exists(self) -> bool:
        """Whether it can be reached right now."""
        try:
            return Path(self.path).is_dir()
        except OSError:
            return False


class LocalFile(Base):
    """A music file on the user's computer, so that it is only read again after a change."""

    __tablename__ = "local_files"

    path: str = Column(String(1000), primary_key=True)
    size: int = Column(Integer, nullable=False)
    mtime: float = Column(Float, nullable=False)
    file_hash: str = Column(String(64), nullable=False, index=True)
    # Taken out of the library, so scans leave it out
    hidden: bool = Column(Boolean, default=False, nullable=False)
    # Chosen by itself, not found in a folder
    added_alone: bool = Column(Boolean, default=False, nullable=False)


class TrackAnalysis(Base):
    """Stores audio analysis results for a track."""

    __tablename__ = "track_analyses"

    id: int = Column(Integer, primary_key=True, index=True, autoincrement=True)
    track_id: int = Column(Integer, ForeignKey("tracks.id", ondelete="CASCADE"), nullable=False, unique=True)
    bpm: float = Column(Float, nullable=True)
    musical_key: str = Column(String(10), nullable=True)
    key_confidence: float = Column(Float, nullable=True)
    energy: float = Column(Float, nullable=True)
    beat_positions: str = Column(Text, nullable=True)  # JSON string
    phrase_boundaries: str = Column(Text, nullable=True)  # JSON string
    vocal_activity: str = Column(Text, nullable=True)  # JSON string
    # Version of the mix profile these results come from
    profile_version: int = Column(Integer, nullable=True)
    analysis_status: str = Column(
        Enum(AnalysisStatus, name="analysis_status_enum"),
        default=AnalysisStatus.PENDING,
        nullable=False,
    )
    created_at: datetime = Column(DateTime, default=_utcnow, nullable=False)
    updated_at: datetime = Column(DateTime, default=_utcnow, onupdate=_utcnow, nullable=False)

    # Relationships
    track = relationship("Track", back_populates="analysis")

    def __repr__(self) -> str:
        return f"<TrackAnalysis(id={self.id}, track_id={self.track_id}, status='{self.analysis_status}')>"


class Playlist(Base):
    """Represents a user-created playlist."""

    __tablename__ = "playlists"

    id: int = Column(Integer, primary_key=True, index=True, autoincrement=True)
    name: str = Column(String(500), nullable=False, index=True)
    description: str = Column(Text, nullable=True)
    created_at: datetime = Column(DateTime, default=_utcnow, nullable=False)
    updated_at: datetime = Column(DateTime, default=_utcnow, onupdate=_utcnow, nullable=False)

    # Relationships
    tracks = relationship("PlaylistTrack", back_populates="playlist", cascade="all, delete-orphan", order_by="PlaylistTrack.position")

    def __repr__(self) -> str:
        return f"<Playlist(id={self.id}, name='{self.name}')>"


class PlaylistTrack(Base):
    """Association table linking playlists to tracks with ordering."""

    __tablename__ = "playlist_tracks"
    __table_args__ = (Index("ix_playlist_tracks_playlist_position", "playlist_id", "position"),)

    id: int = Column(Integer, primary_key=True, index=True, autoincrement=True)
    playlist_id: int = Column(Integer, ForeignKey("playlists.id", ondelete="CASCADE"), nullable=False)
    track_id: int = Column(Integer, ForeignKey("tracks.id", ondelete="CASCADE"), nullable=False, index=True)
    position: int = Column(Integer, nullable=False)
    added_at: datetime = Column(DateTime, default=_utcnow, nullable=False)

    # Relationships
    playlist = relationship("Playlist", back_populates="tracks")
    track = relationship("Track", back_populates="playlist_entries")

    def __repr__(self) -> str:
        return f"<PlaylistTrack(playlist_id={self.playlist_id}, track_id={self.track_id}, pos={self.position})>"


class TransitionHistory(Base):
    """Records transition events between tracks for learning and feedback."""

    __tablename__ = "transition_history"

    id: int = Column(Integer, primary_key=True, index=True, autoincrement=True)
    from_track_id: int = Column(Integer, ForeignKey("tracks.id", ondelete="CASCADE"), nullable=False, index=True)
    to_track_id: int = Column(Integer, ForeignKey("tracks.id", ondelete="CASCADE"), nullable=False, index=True)
    transition_score: float = Column(Float, nullable=True)
    transition_duration: float = Column(Float, nullable=True)
    transition_type: str = Column(String(50), nullable=True)
    user_rating: int = Column(Integer, nullable=True)
    created_at: datetime = Column(DateTime, default=_utcnow, nullable=False, index=True)

    # Relationships
    from_track = relationship("Track", foreign_keys=[from_track_id], back_populates="transitions_from")
    to_track = relationship("Track", foreign_keys=[to_track_id], back_populates="transitions_to")

    def __repr__(self) -> str:
        return f"<TransitionHistory(from={self.from_track_id}, to={self.to_track_id}, score={self.transition_score})>"


class TrackLyric(Base):
    """Stores cached synced and plain lyrics for a track."""

    __tablename__ = "track_lyrics"

    id: int = Column(Integer, primary_key=True, index=True, autoincrement=True)
    track_id: int = Column(Integer, ForeignKey("tracks.id", ondelete="CASCADE"), nullable=False, unique=True)
    provider: str = Column(String(50), default="lrclib", nullable=False)
    provider_record_id: int = Column(Integer, nullable=True)
    album: str = Column(String(500), nullable=True)
    duration: float = Column(Float, nullable=True)
    language: str = Column(String(20), nullable=True)
    has_synced: bool = Column(Boolean, default=False, nullable=False)
    has_word_sync: bool = Column(Boolean, default=False, nullable=False)
    fetch_status: str = Column(String(30), default="success", nullable=False)
    last_fetched: datetime = Column(DateTime, default=_utcnow, nullable=False)
    plain_lyrics: str = Column(Text, nullable=True)
    synced_lyrics: str = Column(Text, nullable=True)
    lyricsfile: str = Column(Text, nullable=True)
    instrumental: bool = Column(Boolean, default=False, nullable=False)
    source: str = Column(String(50), default="lrclib", nullable=False)
    created_at: datetime = Column(DateTime, default=_utcnow, nullable=False)
    updated_at: datetime = Column(DateTime, default=_utcnow, onupdate=_utcnow, nullable=False)

    # Relationships
    track = relationship("Track", back_populates="lyrics")

    def __repr__(self) -> str:
        return f"<TrackLyric(track_id={self.track_id}, source='{self.source}', instrumental={self.instrumental})>"

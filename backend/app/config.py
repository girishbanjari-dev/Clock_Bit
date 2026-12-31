"""Application configuration using pydantic-settings."""

from pathlib import Path
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    """AutoMix AI application settings.

    All settings can be overridden via environment variables.
    """

    APP_NAME: str = "AutoMix AI"
    APP_VERSION: str = "0.1.0"
    DEBUG: bool = False

    # Storage paths (relative to backend/ directory)
    MUSIC_STORAGE_PATH: str = "../storage/music"
    DATABASE_URL: str = "sqlite:///../storage/database/automix.db"
    WAVEFORM_PATH: str = "../storage/waveforms"
    ANALYSIS_PATH: str = "../storage/analysis"
    COVER_PATH: str = "../storage/covers"

    # Loudness songs are brought to for playback; most masters are louder than this
    TARGET_LOUDNESS_LUFS: float = -12.0

    # File upload constraints
    MAX_FILE_SIZE_MB: int = 50
    ALLOWED_EXTENSIONS: list[str] = ["mp3", "wav", "flac"]

    # CORS
    CORS_ORIGINS: list[str] = ["http://localhost:5173"]

    @property
    def max_file_size_bytes(self) -> int:
        """Return the maximum file size in bytes."""
        return self.MAX_FILE_SIZE_MB * 1024 * 1024

    @property
    def music_storage_resolved(self) -> Path:
        """Return the resolved absolute path to music storage."""
        return (Path(__file__).parent.parent / self.MUSIC_STORAGE_PATH).resolve()

    @property
    def waveform_path_resolved(self) -> Path:
        """Return the resolved absolute path to waveform storage."""
        return (Path(__file__).parent.parent / self.WAVEFORM_PATH).resolve()

    @property
    def cover_path_resolved(self) -> Path:
        """Return the resolved absolute path to stored album covers."""
        return (Path(__file__).parent.parent / self.COVER_PATH).resolve()

    @property
    def analysis_path_resolved(self) -> Path:
        """Return the resolved absolute path to analysis storage."""
        return (Path(__file__).parent.parent / self.ANALYSIS_PATH).resolve()

    model_config = {"env_prefix": "AUTOMIX_"}


settings = Settings()

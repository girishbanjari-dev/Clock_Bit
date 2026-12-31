"""AutoMix AI — Pydantic Schemas for Intelligent Transitions."""

from datetime import datetime
from typing import Any, Literal
from pydantic import BaseModel, Field


class TransitionPlanRequest(BaseModel):
    """Request payload for planning a transition between two tracks."""

    from_track_id: int = Field(..., description="Outgoing track ID")
    to_track_id: int = Field(..., description="Incoming track ID")
    style: Literal["smooth", "balanced", "energetic"] = Field(
        default="balanced", description="Aesthetic mixing style"
    )
    target_duration: float | None = Field(
        default=None, ge=4.0, le=45.0, description="Optional custom duration in seconds"
    )
    beat_matching: bool = Field(default=True, description="Line up beats and glide between tempos")
    bass_management: bool = Field(default=True, description="Enable automatic bass-swap EQ curves")
    last_type: str | None = Field(default=None, description="How the last mix was made, for variety")
    vocal_protection: bool = Field(default=True, description="Enable vocal clash protection")


class TransitionScoreBreakdown(BaseModel):
    """Detailed score breakdown across the 5 AutoMix dimensions."""

    bpm_score: float
    harmonic_score: float
    phrase_score: float
    energy_score: float
    vocal_score: float


class TransitionPlanResponse(BaseModel):
    """Complete transition plan with scores, timing cues, and EQ automation."""

    from_track_id: int
    from_track_title: str
    from_track_artist: str | None
    to_track_id: int
    to_track_title: str
    to_track_artist: str | None
    overall_score: float
    rating: str
    scores: TransitionScoreBreakdown
    transition_type: str
    fade_shape: str = "blend"
    eq_strategy: str
    duration: float
    outgoing_start_cue: float
    incoming_start_cue: float
    tempo_adjustment: float
    beat_matched: bool = False
    beats: int | None = None
    outgoing_bpm: float | None = None
    incoming_bpm: float | None = None
    camelot_outgoing: str
    camelot_incoming: str
    eq_automation: list[dict[str, Any]]
    filter_automation: list[dict[str, float]] = []
    echo: dict[str, float] | None = None
    loop: dict[str, float] | None = None
    recommendations: list[str]


class CompatibilityItemResponse(BaseModel):
    """Summary compatibility item for ranking next potential tracks."""

    track_id: int
    title: str
    artist: str | None
    bpm: float | None
    camelot_key: str | None
    energy: float | None
    overall_score: float
    rating: str
    tempo_adjustment: float
    recommendation: str


class TransitionHistoryCreate(BaseModel):
    """Payload to record an executed transition."""

    from_track_id: int
    to_track_id: int
    transition_score: float | None = None
    transition_duration: float | None = None
    transition_type: str | None = None
    user_rating: int | None = Field(default=None, ge=1, le=5)


class TransitionRating(BaseModel):
    """A listener's opinion of a transition; null takes it back."""

    user_rating: int | None = Field(ge=1, le=5)


class TransitionHistoryResponse(BaseModel):
    """Stored transition record."""

    id: int
    from_track_id: int
    from_track_title: str
    to_track_id: int
    to_track_title: str
    transition_score: float | None
    transition_duration: float | None
    transition_type: str | None
    user_rating: int | None
    created_at: datetime

    model_config = {"from_attributes": True}


class SmartShuffleRequest(BaseModel):
    """Request payload to intelligently order tracks by BPM and harmonic compatibility."""

    current_track_id: int | None = Field(default=None, description="Anchor track currently playing")
    track_ids: list[int] = Field(default_factory=list, description="IDs of queue/playlist tracks to reorder")
    recent_track_ids: list[int] = Field(default_factory=list, description="IDs of recently played tracks to exclude")
    energy_preference: str = Field(default="balanced", description="smooth, balanced, or energetic")
    diversity_level: str = Field(default="balanced", description="similarity, balanced, or variety")
    transition_duration: float = Field(default=8.0, description="Target transition duration in seconds")


class SmartShuffleItem(BaseModel):
    """Item in the intelligently ordered smart shuffle sequence."""

    track_id: int
    title: str
    artist: str | None = None
    bpm: float | None = None
    camelot_key: str | None = None
    compatibility_score: float = 100.0
    reason: str = "Harmonic beat match"
    bpm_difference: float | None = None
    harmonic_relationship: str | None = None
    planned_duration: float | None = None
    explanation: str | None = None


class SmartShuffleResponse(BaseModel):
    """Response containing the intelligently ordered track list."""

    ordered_tracks: list[SmartShuffleItem]

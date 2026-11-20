"""AutoMix AI Audio Analysis Engine package."""

from app.audio_analysis.bpm_detector import detect_bpm
from app.audio_analysis.beat_detector import detect_beats
from app.audio_analysis.key_detector import detect_key
from app.audio_analysis.energy_analyzer import analyze_energy
from app.audio_analysis.waveform_generator import generate_waveform_peaks
from app.audio_analysis.analyzer import analyze_track_audio

__all__ = [
    "detect_bpm",
    "detect_beats",
    "detect_key",
    "analyze_energy",
    "generate_waveform_peaks",
    "analyze_track_audio",
]

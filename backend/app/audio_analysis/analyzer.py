"""AutoMix AI — Master Audio Analysis Pipeline Orchestrator.

Loads audio signals and coordinates BPM detection, beat tracking, musical key
estimation, energy profiling, and waveform peak generation. Caches all artifacts
under managed storage directories.
"""

import json
import logging
from pathlib import Path
from typing import Any

import librosa

from app.config import settings
from app.audio_analysis.bpm_detector import detect_bpm
from app.audio_analysis.beat_detector import detect_beats
from app.audio_analysis.key_detector import detect_key
from app.audio_analysis.energy_analyzer import analyze_energy
from app.audio_analysis.waveform_generator import generate_waveform_peaks
from app.audio_analysis.mix_profile import profile_song, save_mix_profile
from app.audio_analysis.vocal_detector import detect_vocal_activity
from app.audio_analysis.phrase_classifier import classify_structure

logger = logging.getLogger(__name__)


def analyze_track_audio(file_path: Path, track_id: int) -> dict[str, Any]:
    """Execute the complete Phase 3 audio intelligence analysis on a music file.

    Args:
        file_path: Absolute or resolved path to the audio file on disk.
        track_id: ID of the track in the database.

    Returns:
        Dict containing all analysis fields ready for database serialization:
            - bpm (float)
            - musical_key (str)
            - key_confidence (float)
            - energy (float)
            - beat_positions (list[float])
            - waveform (list[float])
            - analysis_status (str)
    """
    logger.info("Starting audio analysis for track ID %d (%s)...", track_id, file_path.name)

    # 1. Load audio signal (standard 22.05 kHz mono for music information retrieval)
    y, sr = librosa.load(str(file_path), sr=22050, mono=True)
    duration = float(librosa.get_duration(y=y, sr=sr))

    # 2. Shared onset strength envelope
    onset_env = librosa.onset.onset_strength(y=y, sr=sr)

    # 3. Engine 1: Beat grid for AutoMix, whose tempo is more precise than the tracker's
    mix_profile = profile_song(file_path, y, int(sr))
    save_mix_profile(track_id, file_path, mix_profile)
    bpm = mix_profile["bpm"] or detect_bpm(y=y, sr=sr, onset_envelope=onset_env)

    # 4. Engine 2: Beat Grid & Interval Detection
    beat_data = detect_beats(y=y, sr=sr, onset_envelope=onset_env)

    # 5. Engine 3: Musical Key & Camelot Notation
    key_data = detect_key(y=y, sr=sr)

    # 6. Engine 4: Energy & Dynamics Analysis
    energy_data = analyze_energy(y=y, sr=sr, onset_envelope=onset_env)

    # 7. Engine 5: Structure & Phrase Classification
    structure_data = classify_structure(y=y, sr=sr, bpm=bpm)

    # 8. Engine 6: Vocal Activity Detection
    vocal_data = detect_vocal_activity(y=y, sr=sr)

    # 9. Waveform Peak Generation
    waveform_peaks = generate_waveform_peaks(y=y, num_peaks=200)

    # 10. Cache waveform to storage/waveforms/{track_id}.json
    waveform_dir = settings.waveform_path_resolved
    waveform_dir.mkdir(parents=True, exist_ok=True)
    waveform_file = waveform_dir / f"{track_id}.json"
    with open(waveform_file, "w", encoding="utf-8") as f:
        json.dump(
            {
                "track_id": track_id,
                "duration": round(duration, 2),
                "num_peaks": len(waveform_peaks),
                "peaks": waveform_peaks,
            },
            f,
        )

    # 9. Cache detailed analysis to storage/analysis/{track_id}.json
    analysis_dir = settings.analysis_path_resolved
    analysis_dir.mkdir(parents=True, exist_ok=True)
    analysis_file = analysis_dir / f"{track_id}.json"

    result_payload = {
        "track_id": track_id,
        "bpm": bpm,
        "musical_key": key_data["display_key"],
        "key_raw": key_data["musical_key"],
        "camelot_key": key_data["camelot_key"],
        "key_confidence": key_data["confidence"],
        "energy": energy_data["energy"],
        "energy_details": energy_data,
        "beat_positions": beat_data["beat_positions"],
        "beat_details": beat_data,
        "phrase_boundaries": structure_data,
        "vocal_activity": vocal_data,
        "waveform": waveform_peaks,
        "duration": round(duration, 2),
    }

    with open(analysis_file, "w", encoding="utf-8") as f:
        json.dump(result_payload, f)

    logger.info(
        "Analysis complete for track %d: BPM=%.1f, Key=%s (conf=%.2f), Energy=%.1f%%",
        track_id,
        bpm,
        key_data["display_key"],
        key_data["confidence"],
        energy_data["energy"],
    )

    return result_payload

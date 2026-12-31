"""Cuts a few bars out of a song so that they can be repeated seamlessly."""

import io
from pathlib import Path

import numpy as np
import soundfile as sf

LONGEST_CLIP_SECONDS = 20.0
# The end blends into what came before the start, so the jump back is not heard
SEAM_SECONDS = 0.012
# A loop from a loud part may be this much louder than the part it follows
LARGEST_STEP_DB = 3.0
LEVEL_SECONDS = 2.5


def _level_db(sound: np.ndarray) -> float:
    return 10.0 * float(np.log10(np.mean(np.square(sound)) + 1e-9)) if sound.size else -90.0


def cut_loop(audio_path: Path, start: float, length: float, follows: float | None = None) -> bytes:
    """Return part of an audio file as WAV whose end leads back into its start.

    Args:
        audio_path: The song to cut from.
        start: Where the loop begins, in seconds.
        length: Its length in seconds.
        follows: Where the song is when the loop takes over, to keep it from being much
            louder than what was just playing.

    Raises:
        ValueError: If the file has no sound there.
    """
    with sf.SoundFile(str(audio_path)) as audio:
        rate = audio.samplerate
        first, frames = round(start * rate), round(length * rate)
        seam = min(round(SEAM_SECONDS * rate), first, frames // 4)
        if first + frames > audio.frames:
            raise ValueError("The clip reaches past the end of the song.")
        audio.seek(first - seam)
        sound = audio.read(seam + frames, dtype="float32", always_2d=True)
        gain_db = 0.0
        if follows:
            until = min(round(follows * rate), audio.frames)
            since = max(0, until - round(LEVEL_SECONDS * rate))
            audio.seek(since)
            heard = audio.read(until - since, dtype="float32", always_2d=True)
            gain_db = min(0.0, _level_db(heard) + LARGEST_STEP_DB - _level_db(sound))

    before, clip = sound[:seam], sound[seam:].copy()
    if seam:
        rise = np.linspace(0.0, 1.0, seam, endpoint=False, dtype=np.float32)[:, None]
        clip[-seam:] = clip[-seam:] * np.sqrt(1.0 - rise) + before * np.sqrt(rise)
    clip *= 10.0 ** (gain_db / 20.0)
    result = io.BytesIO()
    sf.write(result, np.clip(clip, -1.0, 1.0), rate, format="WAV", subtype="PCM_16")
    return result.getvalue()

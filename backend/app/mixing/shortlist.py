"""Finds the songs worth a closer look, out of any number of them.

Planning the actual mix of two songs takes a fraction of a millisecond to several
milliseconds, which adds up in a large library. This compares tempo, key and energy
for all songs at once, so only the promising ones need to be planned.
"""

from collections.abc import Sequence

import numpy as np

from app.mixing.harmonic_matcher import parse_camelot

TEMPO_WEIGHT = 0.4
KEY_WEIGHT = 0.35
ENERGY_WEIGHT = 0.25
# Differences at which nothing is left of a score
FARTHEST_TEMPO_OCTAVES = 0.35
FARTHEST_ENERGY = 60.0
UNKNOWN_KEY_SCORE = 0.7

DEFAULT_BPM = 120.0
DEFAULT_ENERGY = 65.0


class SongIndex:
    """Tempo, key and energy of many songs, ready to be compared with one."""

    def __init__(self, songs: Sequence[tuple[float | None, str | None, float | None]]) -> None:
        """Take each song as (bpm, key, energy)."""
        self._tempo = np.log2([max(bpm or DEFAULT_BPM, 1.0) for bpm, _, _ in songs])
        keys = [parse_camelot(key) for _, key, _ in songs]
        self._hour = np.array([key[0] if key else 0 for key in keys])
        self._minor = np.array([bool(key) and key[1] == "A" for key in keys])
        self._energy = np.array([DEFAULT_ENERGY if energy is None else energy for _, _, energy in songs])

    def closeness(self, bpm: float | None, key: str | None, energy: float | None) -> np.ndarray:
        """Rate how well each song could follow the given one, from 0 to 1."""
        apart = self._tempo - np.log2(max(bpm or DEFAULT_BPM, 1.0))
        # Half and double time count as the same tempo
        apart = np.min([np.abs(apart), np.abs(apart - 1), np.abs(apart + 1)], axis=0)
        tempo = np.clip(1.0 - apart / FARTHEST_TEMPO_OCTAVES, 0.0, 1.0)

        own = parse_camelot(key)
        if own:
            ahead = (self._hour - own[0]) % 12
            steps = np.minimum(ahead, 12 - ahead)
            same = self._minor == (own[1] == "A")
            harmony = np.select(
                [steps == 0, (steps == 1) & same, steps == 1, ahead == 7, (steps == 2) & same],
                [1.0, 0.9, 0.75, 0.7, 0.6],
                0.3,
            )
            harmony = np.where(self._hour == 0, UNKNOWN_KEY_SCORE, harmony)
        else:
            harmony = np.full(len(self._hour), UNKNOWN_KEY_SCORE)

        own_energy = DEFAULT_ENERGY if energy is None else energy
        level = np.clip(1.0 - np.abs(self._energy - own_energy) / FARTHEST_ENERGY, 0.0, 1.0)
        return TEMPO_WEIGHT * tempo + KEY_WEIGHT * harmony + ENERGY_WEIGHT * level


def closest(closeness: np.ndarray, count: int) -> np.ndarray:
    """Positions of the highest values, best first."""
    if len(closeness) > count:
        top = np.argpartition(-closeness, count)[:count]
    else:
        top = np.arange(len(closeness))
    return top[np.argsort(-closeness[top], kind="stable")]

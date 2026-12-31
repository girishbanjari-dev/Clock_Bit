# AutoMix AI — Audio Engine Specification

## Overview

The AutoMix AI playback architecture centers on a browser-based dual-deck Web Audio engine paired with backend acoustic analysis.

---

## 1. Dual-Deck Architecture (Phase 4)

- **Deck A**: Primary active playback deck.
- **Deck B**: Staged incoming deck; preloaded, beat-aligned, and ready for transition.

```
[ Deck Source ] ─> [ 3-Band EQ ] ─> [ High-pass ] ─> [ Loudness Trim ] ─> [ Crossfader ] ─┐
                                                            └─> [ Echo ] ─────────────────┤
[ other deck, the same ] ─────────────────────────────────────────────────────────────────┤
                                                                                          v
                                              [ Master Volume ] ─> [ Peak Limiter ] ─> output
```

- **Loudness trim**: each song is brought to `TARGET_LOUDNESS_LUFS` (-12 by default), measured after ITU-R BS.1770. Quiet songs are only turned up as far as their peaks allow. Listeners can turn this off with *Even loudness*.
- **Peak limiter**: an AudioWorklet with 5 ms of look-ahead keeps every sample at or below -1 dBFS. A `DynamicsCompressorNode` stands in until it has loaded, or where worklets are unavailable (they need HTTPS or localhost); it does not guarantee the ceiling.
- **Echo**: bypasses the crossfader, so it rings on after its deck has been cut.

---

## 2. Transitions

The backend analyzes each song once (`mix_profile.py`): precise tempo and bar lines at both ends, where it starts, calms down and ends, and how loud it is. `automix.py` then picks a transition for each pair:

| Type | Used when | What happens |
|---|---|---|
| `breakdown` | The song ends with 5 s or more of quieter music | The next song builds up underneath it |
| `bass_swap` | Both beats are steady, tempos within 16% | Beats lock while the tempo glides across; the bassline changes hands once |
| `filter` | As above, but the keys clash | High-pass sweeps thin out each song in turn |
| `echo` | Tempos don't match, and the next song opens strongly | The song stops on a bar line and echoes away |
| `soft_fade` | Anything else | A short fade |

Songs that open quietly are laid over the outgoing song, which stays up longer (`overlay`). When synced lyrics are saved for a song, the start and length are chosen to avoid singing.

### Beat lock
Audio elements start and seek with an unpredictable delay, so the incoming song starts silently, is moved into place by seeking, and is then steered with speed changes of at most 2.5%.

### Known limits
- Bar lines are estimated, and can be off by a beat in some songs.
- Songs without synced lyrics are mixed without knowing where the singing is.

---

## 3. Transition Scoring Formula

$$\text{Transition Score} = 0.25 \times \text{BPM} + 0.20 \times \text{Key} + 0.25 \times \text{Phrase} + 0.15 \times \text{Energy} + 0.15 \times \text{Vocal}$$

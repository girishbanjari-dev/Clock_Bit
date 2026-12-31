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

The backend analyzes each song once (`mix_profile.py`): precise tempo and bar lines at both ends, where it starts, calms down and ends, how loud and lively it is, when it is sung, and its sections. `automix.py` then picks a transition for each pair:

| Type | Used when | What happens |
|---|---|---|
| `breakdown` | The song ends with 5 s or more of quieter music | The next song builds up underneath it |
| `bass_swap` | Both beats are steady, tempos within 16% | Beats lock while the tempo glides across; the bassline changes hands once |
| `filter` | As above, but the keys clash | High-pass sweeps thin out each song in turn |
| `loop` | Both beats are steady, tempos within 8%, and the song is sung to its end | The song stays on 1, 2 or 4 of its bars without singing, thinner and thinner, while the next one arrives |
| `echo` | Tempos don't match, and the next song opens strongly | The song stops on a bar line and echoes away |
| `soft_fade` | Anything else | A short fade |

Songs that open quietly are laid over the outgoing song, which stays up longer (`overlay`). The start and length are chosen to avoid singing, using synced lyrics where there are any and the vocal detector otherwise. Songs that clearly move in four-bar phrases are mixed on a phrase line.

Where a bass swap and a filter mix both fit, the one that was not used last is chosen.

A loop is cut on the server (`loop_clip.py`) so that it repeats without a click, and is never more than 3 dB louder than what it follows. It replaces the song inside its deck, which plays on unheard to keep the beat lock going. The next song is held at the outgoing tempo, and returns to its own over 10 s after the mix. If the loop has not loaded in time, the songs are mixed beat-matched without it.

### Playback modes
| Mode | What happens at the end of a song |
|---|---|
| Normal | The next song starts, without mixing |
| Assisted | The next mix is suggested, and only played if the listener approves it |
| AutoMix | The next song is mixed in |
| AI DJ | As AutoMix, and new songs are chosen when the queue runs out |

A preview plays on a separate pair of decks (`MixPreview.ts`), so it never moves the real ones.

### Beat lock
Audio elements start and seek with an unpredictable delay, so the incoming song starts silently, is moved into place by seeking, and is then steered with speed changes of at most 2.5%.

### Known limits
- Bar lines are estimated, and can be off by a beat in some songs.
- The vocal detector is wrong about a quarter of instrumental moments, most often in Hindi film songs with a lead instrument. It has not been tested on songs without any singing.

---

## 3. Music Analysis

Everything here is signal processing with fixed rules, except the vocal detector, which is a small trained model. The figures come from a library of 99 pop, dance and Hindi film songs, 30 of them with synced lyrics to compare against.

| What | How | Checked against | Result |
|---|---|---|---|
| Singing | Logistic regression on timbre, stereo width and tonality (`vocal_detector.py`) | Lyric timing, on songs the model had not seen | Finds 84% of sung and 73% of instrumental moments |
| Sections | Changes in sound and level, on bar lines (`phrase_classifier.py`) | Where lyrics start repeating or pause | 56% of changes found within 2.5 s, 25% by chance |
| Chorus or verse | Loudness and repetition | Repeated lyric lines | 61% of repeated lines called chorus, and 39% of other lines: for display only |
| Key | Krumhansl-Schmuckler (`key_detector.py`) | 33 well-known songs | 28 right or the relative key |
| Energy | Level, brightness and rhythm, 0-100 (`energy_analyzer.py`) | 26 clearly calm or lively songs | Ranks 96% of pairs correctly |

To retrain the vocal detector once more songs have synced lyrics, run this from `backend/`. Without `--save` it only reports:

```powershell
.\.venv\Scripts\python ..\scripts\train_vocal_model.py --save
```

---

## 4. Transition Scoring Formula

$$\text{Transition Score} = 0.25 \times \text{BPM} + 0.20 \times \text{Key} + 0.25 \times \text{Phrase} + 0.15 \times \text{Energy} + 0.15 \times \text{Vocal}$$

*Phrase* rates the planned mix: its type, and whether it starts on a phrase. *Vocal* takes off points for singing that is faded out or overlaps (`blend_score.py`). These weights are rules chosen by hand, not learned.

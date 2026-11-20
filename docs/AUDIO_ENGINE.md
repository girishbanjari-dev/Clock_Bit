# AutoMix AI — Audio Engine Specification

## Overview

The AutoMix AI playback architecture centers on a browser-based dual-deck Web Audio engine paired with backend acoustic analysis.

---

## 1. Dual-Deck Architecture (Phase 4)

- **Deck A**: Primary active playback deck.
- **Deck B**: Staged incoming deck; preloaded, beat-aligned, and ready for transition.

```
       [ Deck A Source ] ──> [ 3-Band EQ A ] ──> [ Gain Node A ] ──┐
                                                                    ├──> [ Master Gain ] ──> [ Destination ]
       [ Deck B Source ] ──> [ 3-Band EQ B ] ──> [ Gain Node B ] ──┘
```

---

## 2. Transition Mechanics (Phase 5)

### Equal-Power Crossfade Model
To maintain consistent perceived loudness throughout a mix:

$$\text{Outgoing Gain}(t) = \cos\left(\frac{\pi t}{2T}\right)$$
$$\text{Incoming Gain}(t) = \sin\left(\frac{\pi t}{2T}\right)$$

Where:
- $t$: Elapsed transition time
- $T$: Total transition duration (5–30 seconds)

### Frequency-Aware & Bass Management (Phase 6)
- **Bass Swap**: Drop outgoing low-shelf gain right before incoming bass kicks in on the phrase drop to prevent low-end phase muddiness.
- **Vocal Protection**: Lower the mid-band of the incoming track if overlapping active vocal sections are detected.

---

## 3. Transition Scoring Formula

$$\text{Transition Score} = 0.25 \times \text{BPM} + 0.20 \times \text{Key} + 0.25 \times \text{Phrase} + 0.15 \times \text{Energy} + 0.15 \times \text{Vocal}$$

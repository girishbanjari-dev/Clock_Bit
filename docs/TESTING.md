# AutoMix AI — Testing Strategy

## Overview

Testing is split across frontend unit/integration testing, Web Audio engine verification, and backend API/DSP audio analysis test suites.

---

## Backend Test Suites (`backend/tests/`)

| Test File | Scope | Key Validations |
|---|---|---|
| `test_health.py` | Health & System | `/api/health` status, versioning, system uptime |
| `test_tracks.py` | Track Management | SHA-256 deduplication, file size limits, HTTP Range streaming, cascade deletes |
| `test_playlists.py` | Playlists | Playlist CRUD, track positioning, deletion integrity |
| `test_audio_analysis.py` | Audio Analysis | Librosa BPM detection, beat grid, Camelot musical key, energy profile, waveform peaks |
| `test_audio_flow.py` | End-to-End Pipeline | Full audio import &rarr; metadata extraction &rarr; analysis caching &rarr; streaming |
| `test_transitions.py` | Transition Intelligence | 5-factor scoring model, Camelot harmonic shifts, phrase alignment cues, tempo ratio |
| `test_ai_mixing.py` | Advanced AI Mixing | Vocal Activity Detection (VAD 300–3400 Hz), structural phrase segmentation, vocal protection |
| `test_production_hardening.py` | Production Hardening | Path traversal storage guards, extension security, equal-power energy conservation ($\cos^2 + \sin^2 = 1$), extreme BPM handling |
| `test_automix.py` | AutoMix | Beat grid accuracy, blend planning, bass swap, mix profile cache |
| `test_imports_and_vocals.py` | Imports & Vocals | One analysis at a time, simultaneous duplicate uploads, restart recovery, storage containment, mixing around the singing |
| `test_regressions.py` | Fixed Bugs | Recommendations, smart shuffle, lyrics caching and overrides, playlist counts, interrupted analysis |

`conftest.py` points every test at temporary storage, so running the suite never touches your real library.

---

## Running Backend Tests

```powershell
cd backend
.\.venv\Scripts\Activate.ps1
pytest -v
```

---

## Frontend Testing & Verification

- **TypeScript Typechecking**: `tsc -b` for strict type enforcement across all stores, audio engines, and UI components.
- **Production Bundling**: `vite build` for asset compression, tree-shaking, and CSS compilation.
- **Audio Engine Safety**:
  - `DynamicsCompressorNode` brickwall peak limiter prevents digital clipping ($\gt 0\text{ dBFS}$) during dual-deck crossfades.
  - Trigonometric equal-power crossfader preserves constant perceived acoustic power across the entire transition sweep.
  - Seamless fallback to linear crossfade or direct cut on audio interruption.

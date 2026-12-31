# AutoMix AI — Testing Strategy

## Overview

Run everything with `.\scripts\run_tests.ps1`. GitHub runs the same checks on every push (`.github/workflows/checks.yml`): the backend on Python 3.12 and 3.15, and the frontend's lint, tests and build.

What the tests don't cover: how a mix sounds, and the interface as a whole, which was checked by hand in the browser.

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
| `test_database_and_scale.py` | Database & Scale | Upgrading an old library, backups, failed upgrades, big libraries, full disk, oversized uploads |
| `test_deck_view.py` | DJ Decks | Waveform bands, beat grids, deck view caching, rating transitions |
| `test_music_analysis.py` | Music Analysis | Vocal model inputs, silence and mono files, section boundaries, energy, phrase alignment, blend scores, upgrading older analyses |
| `test_transition_types.py` | Loudness & Transitions | BS.1770 reference tone, loudness trim, choice of transition type, quiet intros and endings |
| `test_keys_and_playlists.py` | Keys & Playlists | Every major and minor key on synthetic chords, playlist order, duplicates, deletions |
| `test_music_folders.py` | Music Folders | Playing from the user's files without changing them, switching from copies, moved, changed and missing files, removing songs and folders, access from other websites |
| `test_lyrics_providers.py` | Lyrics Lookup | Titles and artists as providers know them, the order of providers, other recordings, providers that fail |
| `test_analysis_speed.py` | Analysis Order and Speed | Steps side by side give the same results as one by one, songs needed soon go first, damaged files |
| `test_covers_and_loops.py` | Covers & Loops | Covers and their colours, damaged pictures, clean-up, loops without clicks or jumps in level, when a loop is chosen, varying transitions |
| `test_regressions.py` | Fixed Bugs | Recommendations, smart shuffle, lyrics caching and overrides, playlist counts, interrupted analysis |

`conftest.py` points every test at temporary storage, including Numba's compiled code, so running the suite never touches your real library or the app.

---

## Running Backend Tests

```powershell
cd backend
.\.venv\Scripts\Activate.ps1
pytest -v
```

---

## Frontend Testing & Verification

- **Audio Tests**: `npm test` runs the tests of the crossfader, beat lock, EQ, effects, limiter, blend fitting, library filters and long lists in `frontend/tests/` with Node's built-in runner (Node 22.18 or newer).
- **TypeScript Typechecking**: `tsc -b` for strict type enforcement across all stores, audio engines, and UI components.
- **Production Bundling**: `vite build` for asset compression, tree-shaking, and CSS compilation.
- **Audio Engine Safety**:
  - A look-ahead peak limiter keeps the output at or below -1 dBFS.
  - The crossfader keeps the combined power of both songs constant during a blend.
  - The beat lock never moves a song that can already be heard; it only bends its speed slightly.

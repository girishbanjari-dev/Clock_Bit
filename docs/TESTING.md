# AutoMix AI — Testing Strategy

## Overview

Testing is split across frontend unit/integration testing and backend API/DSP audio analysis verification.

---

## Backend Testing

### 1. Unit Tests (`backend/tests/`)
- API endpoints: Health check, track import, playlist CRUD.
- File integrity: SHA-256 duplicate detection, file size boundaries.
- Database: Cascade deletes (deleting a track purges analyses and playlist entries).

### 2. Audio Processing Tests (Phase 3+)
- BPM accuracy against standard EDM/Pop reference test datasets.
- Beat grid alignment tolerance ($\le 30$ ms).
- Key detection accuracy across Camelot wheel harmonic shifts.

---

## Frontend Testing

- TypeScript compilation (`tsc -b`).
- Production bundling (`vite build`).
- State management verification with Zustand.
- Web Audio API node connections and lifecycle.

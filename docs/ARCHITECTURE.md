# AutoMix AI — System Architecture

## Overview

AutoMix AI follows a modern decoupled architecture separating real-time browser audio playback from compute-intensive backend audio intelligence and transition generation.

```
                 USER
                   │
                   ▼
       REACT + TYPESCRIPT FRONTEND (Vite, Tailwind, Zustand)
                   │
        ┌──────────┴──────────┐
        │          │          │
        ▼          ▼          ▼
     Library    Player     AutoMix UI
        │          │          │
        └──────────┬──────────┘
                   │
             API COMMUNICATION (Axios / REST)
                   │
                   ▼
             FASTAPI BACKEND (Python 3.15, Uvicorn)
                   │
        ┌──────────┴──────────┐
        │                     │
        ▼                     ▼
   AUDIO ANALYSIS        MIX INTELLIGENCE
        │                     │
        ▼                     ▼
   BPM DETECTION        TRANSITION SCORING
   BEAT DETECTION       PHRASE ALIGNMENT
   KEY DETECTION        TEMPO MATCHING
   ENERGY ANALYSIS      EQ PLANNING
   VOCAL ANALYSIS       MIX PLANNING
        │                     │
        └──────────┬──────────┘
                   │
                   ▼
             SQLITE DATABASE (SQLAlchemy ORM, WAL Mode)
                   │
                   ▼
            ANALYSIS RESULTS
                   │
                   ▼
          WEB AUDIO API ENGINE (Browser-side)
                   │
        ┌──────────┴──────────┐
        │                     │
        ▼                     ▼
      DECK A                DECK B
        │                     │
        └──────────┬──────────┘
                   │
                   ▼
          INTELLIGENT CROSSFADE
                   │
                   ▼
             AUDIO OUTPUT
```

## Architectural Layers

### 1. Frontend Layer (`frontend/`)
- **Technology**: React 19, TypeScript, Vite, Tailwind CSS v4, Zustand.
- **Role**: User interface, playlist & library management, visualization, and browser Web Audio execution.
- **State Management**: Zustand stores (`useLibraryStore`, `usePlayerStore`, `usePlaylistStore`, `useUIStore`).

### 2. Backend API Layer (`backend/app/api/`)
- **Technology**: FastAPI, Pydantic v2, Uvicorn.
- **Role**: RESTful endpoints for track import, metadata, playback queues, and analysis requests.
- **Static Streaming**: Audio files stored under `storage/music/` served via `/static/music/`.

### 3. Data & Storage Layer (`storage/` & `backend/app/database/`)
- **Technology**: SQLite 3 with SQLAlchemy 2.0.
- **Storage Directories**:
  - `storage/music/`: Original audio files (deduplicated by SHA-256).
  - `storage/waveforms/`: Pre-computed waveform peak data.
  - `storage/analysis/`: Raw acoustic feature caches.
  - `storage/database/`: SQLite database file (`automix.db`).

### 4. Audio Engine & Intelligence Layer (Phases 3–6)
- **Signal Processing**: Librosa, NumPy, SciPy, SoundFile.
- **Dual-Deck Playback**: Browser Web Audio API dual-deck playback with synchronized gain & EQ automation.

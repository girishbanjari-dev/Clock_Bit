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

#### Upgrading the database
The schema version is kept in SQLite's `user_version`. When the server starts with an older database, `app/database/migrations.py`:

1. copies it to `storage/database/backups/` (the five newest copies are kept),
2. runs the missing migrations in one transaction, and
3. checks that no rows were lost and nothing refers to a missing row.

If anything fails, the database stays as it was and the server says why instead of starting. To go back to a backup, stop the server, delete `automix.db`, `automix.db-wal` and `automix.db-shm`, and copy the backup to `storage/database/automix.db`.

To change the schema, update `models.py` and append a function to `MIGRATIONS`. Never edit the existing ones.

Songs are stored by file name, relative to `storage/music/`, so the project folder can be moved.

#### Background work
Imported songs are analyzed one at a time by `analysis_queue.py`. Songs analyzed by an older version are upgraded in the background after a start (`mix_profile_service.py`). `GET /api/status` reports both.

#### Large libraries
Ranking songs compares tempo, key and energy for the whole library at once (`shortlist.py`), and plans the actual mix only for the closest ones. Long lists draw only the rows on screen (`useVisibleRows.ts`).

### 4. Audio Engine & Intelligence Layer (Phases 3–6)
- **Signal Processing**: Librosa, NumPy, SciPy, SoundFile.
- **Dual-Deck Playback**: Browser Web Audio API dual-deck playback with synchronized gain & EQ automation.

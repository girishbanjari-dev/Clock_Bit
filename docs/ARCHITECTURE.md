# AutoMix AI — System Architecture

## Overview

The backend analyzes songs and plans mixes; the browser plays them. They share nothing but a REST API, so playback never waits for analysis.

```
 BROWSER                                      BACKEND
 React interface                              FastAPI routes (app/api/)
   │                                            │
 Zustand stores  ──────── REST API ────────►  Services (app/services/)
   │                                            │  analysis queue, library upgrade,
 Audio engine (src/audio/)                      │  lyrics, vocal timing
   two decks ─► crossfader ─► limiter           │
   beat lock, effects, preview                Analysis (app/audio_analysis/)     Mixing (app/mixing/)
                                                tempo, bars, key, loudness,        transition planner,
                                                energy, singing, sections          Smart Shuffle, matches
                                                │
                                              SQLite, and files under storage/
```

## Architectural Layers

### 1. Frontend Layer (`frontend/`)
- **Technology**: React 19, TypeScript, Vite, Tailwind CSS v4, Zustand.
- **Role**: User interface, playlist & library management, visualization, and browser Web Audio execution.
- **State Management**: Zustand stores (`useLibraryStore`, `usePlayerStore`, `usePlaylistStore`, `useUIStore`).

### 2. Backend API Layer (`backend/app/api/`)
- **Technology**: FastAPI, Pydantic v2, Uvicorn.
- **Role**: RESTful endpoints for track import, metadata, playback queues, and analysis requests.
- **Streaming**: the decks play `GET /api/tracks/{id}/stream`, which supports seeking.
- **One at a time**: the server locks its library (`single_instance.py`), so a second copy stops before it touches the database.

### 3. Data & Storage Layer (`storage/` & `backend/app/database/`)
- **Technology**: SQLite 3 with SQLAlchemy 2.0.
- **Storage Directories**:
  - `storage/music/`: Copies of songs uploaded through `POST /api/tracks/import` (deduplicated by SHA-256). The app itself no longer copies songs.
  - `storage/waveforms/`: Pre-computed waveform peak data.
  - `storage/analysis/`: Raw acoustic feature caches.
  - `storage/covers/`: Album covers taken from the audio files, in two sizes. Made again when missing.
  - `storage/database/`: SQLite database file (`automix.db`).

#### Upgrading the database
The schema version is kept in SQLite's `user_version`. When the server starts with an older database, `app/database/migrations.py`:

1. copies it to `storage/database/backups/` (the five newest copies are kept),
2. runs the missing migrations in one transaction, and
3. checks that no rows were lost and nothing refers to a missing row.

An upgrade does not start while another program has the database open. If anything fails, the database stays as it was and the server says why instead of starting. To go back to a backup, stop the server, delete `automix.db`, `automix.db-wal` and `automix.db-shm`, and copy the backup to `storage/database/automix.db`.

To change the schema, update `models.py` and append a function to `MIGRATIONS`. Never edit the existing ones.

Copied songs are stored by file name, relative to `storage/music/`, so the project folder can be moved. Songs from the user's folders are stored by full path.

### Music folders

`folder_service.py` looks through the music folders when the server starts, when one is added, and on request. A file is identified by the hash of its contents, and only read again when its size or date changes (`local_files`). That is how a moved file stays the same song, and how a song that was copied earlier switches to the original without being analyzed again: caches are named after the contents, not the file.

The user's own files are only ever read. `DELETE /api/folders/copies` deletes copies in `storage/music/`, and only those whose original has the same contents and has not changed since it was read.

#### Background work
Imported songs are analyzed one at a time by `analysis_queue.py`. Songs analyzed by an older version are upgraded in the background after a start (`mix_profile_service.py`). `GET /api/status` reports both.

#### Large libraries
Ranking songs compares tempo, key and energy for the whole library at once (`shortlist.py`), and plans the actual mix only for the closest ones. Long lists draw only the rows on screen (`useVisibleRows.ts`).

### 4. Audio Engine & Intelligence Layer (Phases 3–6)
- **Signal Processing**: Librosa, NumPy, SciPy, SoundFile.
- **Dual-Deck Playback**: Browser Web Audio API dual-deck playback with synchronized gain & EQ automation.

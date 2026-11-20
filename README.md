# AutoMix AI

### Intelligent Music Mixing & DJ-Style Playback Platform

> **Automatically analyze, synchronize, and mix consecutive songs to create seamless, continuous music experiences.**

![Phase 1: Project Foundation](https://img.shields.io/badge/Phase%201-Completed-brightgreen)
![Frontend](https://img.shields.io/badge/Frontend-React%2019%20%2B%20TypeScript%20%2B%20Vite%20%2B%20Tailwind-61DAFB)
![Backend](https://img.shields.io/badge/Backend-FastAPI%20%2B%20Python%203.15-009688)
![Database](https://img.shields.io/badge/Database-SQLite%20%2B%20SQLAlchemy%202.0-003B57)
![Tests](https://img.shields.io/badge/Tests-Pytest%20Passing-success)

---

## 1. Project Overview

**AutoMix AI** is an intelligent music mixing and playback platform designed to transform ordinary music listening into a continuous DJ-style experience.

Unlike traditional music players that only use simple volume-based crossfading, AutoMix AI analyzes musical characteristics (BPM, key, beat grid, energy, vocal activity) to determine how consecutive songs should transition into each other.

---

## 2. Architecture & Technologies

### Frontend (`frontend/`)
- **React 19** + **TypeScript** with **Vite** bundler
- **Tailwind CSS v4** (`@tailwindcss/vite`) with dark modern DJ console theme
- **Zustand** state stores for library, player, playlists, and UI
- **Lucide React** icon library
- **Web Audio API** engine architecture (dual-deck playback in Phase 4)

### Backend (`backend/`)
- **FastAPI** + **Uvicorn** REST API with CORS support
- **SQLAlchemy 2.0** ORM with SQLite (WAL mode, foreign key enforcement)
- **Audio Processing**: Librosa, NumPy, SciPy, SoundFile
- **Static File Streaming**: Serves audio directly from managed storage

### Storage Structure (`storage/`)
- `storage/music/`: Original audio tracks (deduplicated by SHA-256)
- `storage/waveforms/`: Generated waveform caches
- `storage/analysis/`: Acoustic analysis caches
- `storage/database/`: SQLite database (`automix.db`)

---

## 3. Quick Start Guide

### Prerequisites
- Python 3.12+ (or 3.15)
- Node.js 18+ and npm
- Git

### Backend Setup
```powershell
# From the project root:
cd backend

# Create & activate virtual environment
python -m venv .venv
.\.venv\Scripts\Activate.ps1
# Note: If PowerShell blocks script execution, run:
# Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser

# Install dependencies
pip install -r requirements.txt

# Run server
uvicorn app.main:app --reload --port 8000
```
- API Docs: [http://localhost:8000/docs](http://localhost:8000/docs)
- Health Check: [http://localhost:8000/api/health](http://localhost:8000/api/health)

### Frontend Setup
```powershell
# In a separate terminal:
cd frontend

# Install packages
npm install

# Start development server
npm run dev
```
- Web Application: [http://localhost:5173](http://localhost:5173)

---

## 4. Running Tests

### Backend Unit Tests
```powershell
cd backend
.\.venv\Scripts\Activate.ps1
pytest
```

### Frontend Build & Typecheck
```powershell
cd frontend
npm run build
```

---

## 5. Development Roadmap

- [x] **Phase 1: Project Foundation** (Monorepo setup, FastAPI backend, React/TS UI, SQLite DB, health monitoring)
- [x] **Phase 2: Music Library & Playback** (Local audio streaming, metadata extraction with TinyTag & SoundFile, playlist queueing, format filtering)
- [ ] **Phase 3: Audio Analysis Engine** (Librosa BPM detection, beat grid, musical key, energy profiles)
- [ ] **Phase 4: Dual-Deck Audio Engine** (Web Audio API dual-deck playback, crossfader, 3-band EQ)
- [ ] **Phase 5: Intelligent Transitions** (Beat-matching, phrase alignment, harmonic mixing)
- [ ] **Phase 6: Advanced AI Mixing** (Vocal protection, frequency-aware mixing, bass swapping)
- [ ] **Phase 7: Product Experience** (Smart Mix, AI DJ modes, real-time waveform visuals)
- [ ] **Phase 8: Testing & Production** (Performance tuning, browser compatibility, distribution)

---

## 6. Documentation

Detailed technical docs are available in the `docs/` folder:
- [Architecture](docs/ARCHITECTURE.md)
- [REST API Reference](docs/API.md)
- [Audio Engine Specification](docs/AUDIO_ENGINE.md)
- [Development Roadmap](docs/DEVELOPMENT_ROADMAP.md)
- [Testing Strategy](docs/TESTING.md)

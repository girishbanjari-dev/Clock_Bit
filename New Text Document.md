# AutoMix AI
### Intelligent Music Mixing & DJ-Style Playback Platform

**Automatically analyze, synchronize and mix consecutive songs to create seamless, continuous music experiences.**

![Project Status](https://img.shields.io/badge/Status-Development%20Planning-blue)
![Platform](https://img.shields.io/badge/Platform-Web%20Application-purple)
![Frontend](https://img.shields.io/badge/Frontend-React%20%2B%20TypeScript-61DAFB)
![Backend](https://img.shields.io/badge/Backend-Python%20%2B%20FastAPI-009688)
![License](https://img.shields.io/badge/License-TBD-lightgrey)

---

## 1. Project Overview

AutoMix AI is an intelligent music mixing and playback platform designed to transform ordinary music listening into a continuous DJ-style experience.

Unlike traditional music players that use simple volume-based crossfading, AutoMix AI analyzes musical characteristics and determines how two songs should transition into each other.

The system uses audio signal processing, music analysis algorithms and intelligent transition planning to create natural, synchronized and musically compatible transitions.

Users can import their local music libraries, create playlists, analyze tracks and enable automatic mixing.

### Vision

Build an intelligent music player that understands music and automatically creates professional-style transitions between consecutive songs.

### Core Objective

Make consecutive songs feel like one continuous music mix rather than separate tracks connected by simple volume fading.

---

## 2. Key Features

### 2.1 Intelligent Audio Analysis

- Automatic BPM detection.
- Beat and tempo analysis.
- Musical key detection.
- Energy and loudness analysis.
- Audio waveform generation.
- Musical structure detection.
- Vocal activity analysis.

### 2.2 Intelligent AutoMix

- Automatic beat matching.
- BPM synchronization.
- Phrase-aware transitions.
- Harmonic compatibility analysis.
- Intelligent transition-point selection.
- Automatic transition duration.
- Adaptive crossfading.

### 2.3 Advanced Audio Mixing

- Bass-aware crossfading.
- Vocal-aware mixing.
- Three-band equalizer control.
- Automatic volume balancing.
- Tempo adjustment.
- Frequency-aware transitions.
- Dual-deck audio playback.

### 2.4 Music Library Management

- Import local music files.
- Support MP3, WAV and FLAC.
- Organize music libraries.
- Create and manage playlists.
- Search and filter tracks.
- Store track analysis results.
- Detect duplicate imports.

### 2.5 Playback Modes

| Mode | Description |
|---|---|
| Normal | Standard music playback |
| Smart Mix | Automatically calculates and performs transitions |
| AI DJ | Continuously analyzes upcoming songs and creates DJ-style mixes |

### 2.6 User Controls

- Adjustable transition duration (5–30 seconds).
- Smooth, Balanced and Energetic mixing styles.
- Beat matching On/Off.
- Vocal protection On/Off.
- Bass management On/Off.
- Manual playback controls.
- Volume and equalizer controls.

---

## 3. Technology Stack

### Frontend

| Technology | Purpose |
|---|---|
| React | User interface |
| TypeScript | Type safety |
| Vite | Development server and build tool |
| Tailwind CSS | UI styling |
| Zustand | State management |
| Web Audio API | Real-time audio processing |
| AudioWorklet | Custom audio processing |
| WaveSurfer.js | Waveform visualization |
| Axios | API communication |
| Lucide React | Icons |

### Backend

| Technology | Purpose |
|---|---|
| Python 3.12 | Core backend language |
| FastAPI | REST API framework |
| Uvicorn | ASGI server |
| Librosa | Audio analysis |
| NumPy | Numerical processing |
| SciPy | Digital signal processing |
| SoundFile | Audio file reading |
| FFmpeg | Audio decoding and conversion |
| SQLAlchemy | Database ORM |
| SQLite | Initial database |
| PyTorch | Future machine learning models |

### Development Tools

- Visual Studio Code
- Git and GitHub
- Python virtual environment
- Node.js and npm
- Chrome Developer Tools

---

## 4. System Architecture

AutoMix AI follows a modular frontend-backend architecture.

```text
                 USER
                   |
                   v
       REACT + TYPESCRIPT FRONTEND
                   |
        +----------+----------+
        |          |          |
        v          v          v
     Library    Player     AutoMix UI
        |          |          |
        +----------+----------+
                   |
             API COMMUNICATION
                   |
                   v
             FASTAPI BACKEND
                   |
        +----------+----------+
        |                     |
        v                     v
   AUDIO ANALYSIS        MIX INTELLIGENCE
        |                     |
        v                     v
   BPM DETECTION        TRANSITION SCORING
   BEAT DETECTION      PHRASE ALIGNMENT
   KEY DETECTION       TEMPO MATCHING
   ENERGY ANALYSIS     EQ PLANNING
   VOCAL ANALYSIS      MIX PLANNING
        |                     |
        +----------+----------+
                   |
                   v
             SQLITE DATABASE
                   |
                   v
            ANALYSIS RESULTS
                   |
                   v
          WEB AUDIO API ENGINE
                   |
        +----------+----------+
        |                     |
        v                     v
      DECK A                DECK B
        |                     |
        +----------+----------+
                   |
                   v
          INTELLIGENT CROSSFADE
                   |
                   v
             AUDIO OUTPUT
```

### Architecture Principles

1. Keep frontend and backend responsibilities separate.
2. Perform real-time audio playback and mixing in the browser.
3. Use Python for computational audio analysis and transition planning.
4. Cache analysis results to avoid unnecessary processing.
5. Keep audio processing modules independent and reusable.
6. Use asynchronous jobs for longer audio analysis tasks.
7. Design the audio engine for accurate scheduling and minimal playback interruptions.

---

## 5. Project Folder Structure

```text
AutoMix-AI/
│
├── frontend/
│   ├── public/
│   └── src/
│       ├── app/
│       ├── components/
│       │   ├── player/
│       │   ├── dj/
│       │   ├── library/
│       │   └── common/
│       ├── pages/
│       ├── audio/
│       │   ├── AudioEngine.ts
│       │   ├── AudioDeck.ts
│       │   ├── AudioScheduler.ts
│       │   ├── CrossfadeEngine.ts
│       │   ├── BeatSynchronizer.ts
│       │   ├── EQProcessor.ts
│       │   └── worklets/
│       ├── hooks/
│       ├── stores/
│       ├── services/
│       ├── types/
│       ├── utils/
│       └── styles/
│
├── backend/
│   ├── app/
│   │   ├── api/
│   │   │   ├── routes/
│   │   │   └── schemas/
│   │   ├── services/
│   │   ├── audio_analysis/
│   │   ├── mixing/
│   │   ├── database/
│   │   ├── workers/
│   │   ├── main.py
│   │   └── config.py
│   ├── tests/
│   └── requirements.txt
│
├── storage/
│   ├── music/
│   ├── waveforms/
│   ├── analysis/
│   └── database/
│
├── docs/
│   ├── ARCHITECTURE.md
│   ├── API.md
│   ├── AUDIO_ENGINE.md
│   ├── DEVELOPMENT_ROADMAP.md
│   └── TESTING.md
│
├── scripts/
│   ├── setup_backend.ps1
│   └── setup_frontend.ps1
│
├── .gitignore
├── README.md
└── docker-compose.yml
```

Folders and files will be created progressively as their respective development phases begin.

---

## 6. Audio Intelligence Engine

The Audio Intelligence Engine is the core component of AutoMix AI.

### Engine 1: BPM Detection

Detect the tempo of each track using onset strength and beat-tracking algorithms.

Example:

| Track | BPM |
|---|---:|
| Song A | 128 |
| Song B | 126 |
| Song C | 120 |

The system calculates the required tempo adjustment to synchronize compatible tracks.

### Engine 2: Beat Detection

- Detect individual beat timestamps.
- Generate beat grids.
- Identify downbeats.
- Calculate beat intervals.
- Find synchronization points.

### Engine 3: Musical Key Detection

Analyze chroma features to estimate the musical key and determine harmonic compatibility.

### Engine 4: Energy Analysis

Analyze:

- RMS energy.
- Spectral centroid.
- Spectral flux.
- Loudness.
- Dynamic range.

Use these features to estimate the energy profile of a song.

### Engine 5: Phrase Detection

Identify musical boundaries and structural changes.

Potential sections:

- Intro
- Verse
- Build-up
- Chorus
- Drop
- Breakdown
- Outro

The initial version will use signal-processing-based structural segmentation. Machine learning-based section classification can be introduced later.

### Engine 6: Vocal Analysis

Identify vocal activity and reduce competing vocal overlap during transitions.

Advanced versions may use source separation models such as Demucs.

---

## 7. Intelligent Transition Scoring

AutoMix AI will calculate a compatibility score between two tracks before generating a transition.

Initial scoring model:

```text
Transition Score =

    25% BPM Compatibility
  + 20% Harmonic Compatibility
  + 25% Phrase Alignment
  + 15% Energy Compatibility
  + 15% Vocal Compatibility
```

Each component is normalized to a score between 0 and 100.

Example:

| Parameter | Score |
|---|---:|
| BPM Compatibility | 94 |
| Key Compatibility | 95 |
| Phrase Alignment | 90 |
| Energy Compatibility | 82 |
| Vocal Compatibility | 88 |
| Overall Score | 90.4 |

This is an initial heuristic model. Its weights and thresholds will be evaluated and refined through audio testing and listening feedback.

---

## 8. Audio Mixing Architecture

The playback system uses two independent audio decks.

### Deck A

- Plays the currently active track.
- Maintains playback position.
- Provides outgoing audio.

### Deck B

- Preloads the upcoming track.
- Synchronizes incoming beats.
- Provides incoming audio.

### Transition Process

1. Analyze the current and upcoming tracks.
2. Calculate track compatibility.
3. Select suitable transition points.
4. Synchronize the incoming beat grid.
5. Adjust tempo when appropriate.
6. Apply gain automation.
7. Apply EQ automation.
8. Minimize competing vocals and bass overlap.
9. Complete the transition.
10. Release the previous deck.

### Equal-Power Crossfade

The initial crossfade model uses:

```text
Outgoing Gain = cos(πt / 2T)

Incoming Gain = sin(πt / 2T)
```

Where:

- `t` is elapsed transition time.
- `T` is total transition duration.

More advanced transitions will use adaptive gain curves and frequency-aware mixing.

---

## 9. Database Design

The initial database will use SQLite.

### Tracks

Stores music metadata.

Fields:

- id
- title
- artist
- file_path
- duration
- format
- file_hash
- created_at

### TrackAnalysis

Stores audio analysis results.

Fields:

- track_id
- bpm
- musical_key
- key_confidence
- energy
- beat_positions
- phrase_boundaries
- vocal_activity
- analysis_status

### Playlists

Stores playlist information.

### PlaylistTracks

Stores playlist-track relationships and track ordering.

### TransitionHistory

Stores transition information and user feedback.

---

## 10. API Structure

Initial REST API endpoints:

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/health` | Backend health check |
| POST | `/api/tracks/import` | Import local music |
| GET | `/api/tracks` | Get music library |
| GET | `/api/tracks/{id}` | Get track information |
| POST | `/api/tracks/{id}/analyze` | Start audio analysis |
| GET | `/api/tracks/{id}/analysis` | Get analysis results |
| POST | `/api/playlists` | Create playlist |
| GET | `/api/playlists` | Get playlists |
| POST | `/api/transitions/plan` | Generate transition plan |

Long-running analysis tasks should be processed asynchronously.

WebSockets may be introduced for analysis progress and live status updates.

---

## 11. Development Roadmap

Development will follow eight structured phases.

| Phase | Module | Status |
|---|---|---|
| Phase 1 | Project Foundation | COMPLETED |
| Phase 2 | Music Library & Playback | COMPLETED |
| Phase 3 | Audio Analysis Engine | COMPLETED |
| Phase 4 | Dual-Deck Audio Engine | COMPLETED |
| Phase 5 | Intelligent Transitions | COMPLETED |
| Phase 6 | Advanced AI Mixing | COMPLETED |
| Phase 7 | Product Experience | COMPLETED |
| Phase 8 | Testing & Production Release | COMPLETED |

### Phase 1 — Project Foundation

- Initialize Git repository.
- Create React + TypeScript application.
- Configure FastAPI.
- Establish frontend-backend communication.
- Configure SQLite.
- Build initial dashboard.
- Create documentation.

**Expected Result:** A working application foundation.

### Phase 2 — Music Library & Playback

- Import local music files.
- Display music metadata.
- Implement music playback.
- Create playlists.
- Implement playback controls.
- Add music search and filtering.

**Expected Result:** A functional local music player.

### Phase 3 — Audio Analysis

- BPM detection.
- Beat detection.
- Musical key estimation.
- Energy analysis.
- Waveform generation.
- Analysis caching.

**Expected Result:** An automated music analysis system.

### Phase 4 — Dual-Deck Audio Engine

- Create two independent audio decks.
- Implement audio scheduling.
- Implement crossfade.
- Implement EQ.
- Synchronize playback.

**Expected Result:** A functional two-track mixing engine.

### Phase 5 — Intelligent Transitions

- BPM compatibility.
- Beat matching.
- Tempo synchronization.
- Phrase detection.
- Transition scoring.
- Automatic transition selection.

**Expected Result:** Intelligent DJ-style transitions.

### Phase 6 — Advanced AI Mixing

- Vocal activity detection.
- Bass-aware mixing.
- Advanced phrase classification.
- Adaptive EQ automation.
- Optional AI source separation.

**Expected Result:** Advanced music-aware transitions.

### Phase 7 — Product Experience

- Smart Mix mode.
- AI DJ mode.
- Adjustable mixing settings.
- Track compatibility indicators.
- Playback history.
- Improved UI/UX.

**Expected Result:** Complete AutoMix AI product.

### Phase 8 — Testing & Production

- Audio quality testing.
- Performance optimization.
- Browser compatibility.
- Security testing.
- Error handling.
- Deployment.
- Final documentation.

**Expected Result:** Production-ready application.

---

## 12. Installation and Setup

### Prerequisites

Install the following:

- Python 3.12
- Node.js and npm
- Git
- Visual Studio Code
- FFmpeg

### Step 1: Clone Repository

```bash
git clone <YOUR_GITHUB_REPOSITORY_URL>
cd AutoMix-AI
```

### Step 2: Backend Setup

```powershell
cd backend

python -m venv .venv

.\.venv\Scripts\Activate.ps1

python -m pip install --upgrade pip

pip install -r requirements.txt
```

### Step 3: Frontend Setup

Open another terminal:

```powershell
cd frontend

npm install

npm install axios zustand wavesurfer.js lucide-react

npm install -D tailwindcss @tailwindcss/vite
```

### Step 4: Start Backend

```powershell
cd backend

.\.venv\Scripts\Activate.ps1

uvicorn app.main:app --reload --port 8000
```

### Step 5: Start Frontend

```powershell
cd frontend

npm run dev
```

### Development URLs

| Service | URL |
|---|---|
| Frontend | http://localhost:5173 |
| Backend | http://localhost:8000 |
| API Documentation | http://localhost:8000/docs |

Note: These commands establish the development environment. Additional application configuration and database initialization will be implemented during Phase 1.

---

## 13. Testing Strategy

Each module must be tested independently before integration.

### Audio Analysis Testing

- BPM accuracy.
- Beat timestamp accuracy.
- Key estimation confidence.
- Energy consistency.
- Structural boundary detection.

### Audio Engine Testing

- Dual-deck playback.
- Beat synchronization.
- Crossfade smoothness.
- Audio clipping.
- Volume consistency.
- Playback interruption.
- Browser audio compatibility.

### Intelligent Transition Testing

Test different musical genres:

- EDM
- Pop
- Hip-hop
- Bollywood
- Rock
- Classical
- Instrumental
- Live recordings

### Initial Performance Targets

| Metric | Target |
|---|---|
| BPM estimation error | Within ±2 BPM on suitable tracks |
| Beat alignment | Approximately 30 ms or better on supported material |
| Transition duration | 5–30 seconds |
| Simultaneous decks | 2 |
| Supported formats | MP3, WAV, FLAC |
| Playback gaps | No audible gaps during normal supported operation |

These are engineering goals to validate, not guaranteed results.

---

## 14. Security and File Management

The application must:

- Validate imported audio formats.
- Restrict file sizes.
- Prevent path traversal.
- Avoid arbitrary filesystem access.
- Store imported music in managed storage.
- Validate API inputs.
- Avoid exposing sensitive filesystem paths.
- Keep application configuration and secrets outside source control.

Imported music should remain under the user's control.

---

## 15. Future Enhancements

Potential future developments:

- Machine-learning-based music structure classification.
- Advanced vocal separation.
- Genre-aware mixing.
- Mood-based playlist generation.
- Automatic music recommendations.
- Personalized transition preferences.
- Desktop application.
- Mobile application.
- Multi-user accounts.
- Cloud synchronization.
- Advanced DJ mixing controls.
- Optional integration with permitted external music metadata services.

These features are outside the initial MVP scope.

---

## 16. Important Technical and Licensing Considerations

AutoMix AI is initially a local-audio application.

It will not directly manipulate Spotify streaming audio.

The project will use local audio files that users own or are licensed to process.

Before commercial distribution:

- Review all third-party library licenses.
- Verify codec distribution rights.
- Check source-separation model licenses.
- Respect copyright and music ownership.
- Document applicable privacy and data-retention policies.

The project should remain independent of proprietary streaming playback restrictions.

---

## 17. Development Workflow

The project will follow a controlled development process.

1. Inspect the current project structure.
2. Identify the next development milestone.
3. Define the exact files required.
4. Implement the module.
5. Test the implementation.
6. Fix errors before moving forward.
7. Update README.md and technical documentation.
8. Obtain confirmation before committing completed milestones.
9. Update the development roadmap.
10. Prepare instructions for the next development session.

### Development Rules

- No unnecessary rewrites.
- No premature complexity.
- No unnecessary AI/ML dependencies.
- Keep audio processing modular.
- Maintain readable and reusable code.
- Preserve stable and tested modules.
- Document important architectural decisions.
- Test before integrating.
- Maintain Git history.

---

## 18. Current Project Status

**Current Milestone:** Complete (Phases 1–8 Implemented)

**Overall Status:** Production Ready

**Completed (Phases 1–8):**
- **Phase 1 (Project Foundation):** Monorepo architecture, FastAPI backend, React 19/TypeScript/Tailwind CSS UI, SQLite DB (WAL mode), health check endpoint.
- **Phase 2 (Music Library & Playback):** Local audio streaming with HTTP Range requests, TinyTag and SoundFile metadata parsing, playlist queueing, format filtering chips.
- **Phase 3 (Audio Analysis Engine):** Librosa BPM detection, beat grid timestamping, musical key estimation using chromagram features, energy profiling (RMS, spectral centroid, spectral flux), waveform peak cache generation.
- **Phase 4 (Dual-Deck Audio Engine):** Web Audio API dual-deck architecture (Deck A and Deck B), sample-accurate audio scheduling, equal-power trigonometric crossfader, 3-band frequency EQ.
- **Phase 5 (Intelligent Transitions):** 5-factor musical compatibility scoring engine (BPM 25%, Harmonic Camelot 20%, Phrase 25%, Energy 15%, Vocal 15%), tempo pitch stretching, phrase alignment.
- **Phase 6 (Advanced AI Mixing):** Structural phrase classification (Intro, Verse, Drop, Breakdown, Outro), vocal activity detection (VAD via 300-3400 Hz formant mask), automated bass-swap EQ curves, vocal ducking protection.
- **Phase 7 (Product Experience):** Smart Mix auto-advance, continuous AI DJ mode, track compatibility indicators in library table, transition history logging & dashboard, customizable mixing settings console.
- **Phase 8 (Testing & Production):** Web Audio DynamicsCompressor peak limiter anti-clipping, path traversal storage guards, 8 automated test suites, cross-platform setup & test execution scripts.

---

## 19. Project Goals

The long-term goal is to develop a music application capable of understanding musical structure and producing intelligent, seamless transitions automatically.

AutoMix AI should make music listening feel like having a personal DJ who understands the rhythm, energy, harmony and structure of every song.

**Not just crossfading songs. Understanding how music connects.**

---

## 20. License

License: To be determined.

A suitable open-source license will be selected before public release, after reviewing the project's dependencies and distribution requirements.

---

**AutoMix AI — Intelligent Music. Seamless Transitions.**
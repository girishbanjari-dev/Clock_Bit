# AutoMix AI

### Automatic DJ mixing for your own music library

AutoMix AI plays your songs like a DJ set. It works out the tempo, beats, key, loudness, singing and sections of every song, then plans how each one should flow into the next.

---

## What it does

- **AutoMix**: locks the beats of two songs together and glides from one tempo to the other. Songs that don't fit get a filter sweep, an echo-out, a breakdown mix or a short fade instead.
- **Mixes around the singing**, using synced lyrics where there are any, and a small trained vocal detector otherwise.
- **Four modes**: Normal, Assisted (suggests each mix and waits for your approval), AutoMix, and AI DJ (also picks new songs when the queue runs out).
- **DJ Studio**: two decks with scrolling waveforms, beats and sections, EQ, tempo and volume, a crossfader, and a preview of the next mix.
- **An interface of glass**: takes its colours from the cover of the song that is playing, with a full-window player and lyrics that follow along.
- **Even loudness and no clipping**: songs are levelled, and a look-ahead limiter guards the output.
- **Smart Shuffle**: orders songs by tempo, key, energy and how well they would mix.
- **Plays your files from where they are**: add a folder or single songs, and nothing is copied, moved or changed.
- **Library, playlists, and synced lyrics** from [LRCLIB](https://lrclib.net), or from other providers through [lrcmux](https://lrcmux.dev) when it has none.

Your music stays on your computer. The only thing sent out is the title, artist, album and length of a song when its lyrics are looked up on LRCLIB and, if it has none, on lrcmux. This happens for the current song, and in the mixing modes for the next one if *Vocal guard* is on.

---

## Getting started

You need Windows, Python 3.12 or newer, and Node.js 22.18 or newer. Run the setup once:

```powershell
.\scripts\setup_backend.ps1
```

```powershell
.\scripts\setup_frontend.ps1
```

If PowerShell blocks the scripts, first run `Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser`.

Then start the backend and the frontend, each in its own terminal:

```powershell
cd backend; .\.venv\Scripts\python -m uvicorn app.main:app --port 8000
```

```powershell
cd frontend; npm run dev
```

Open [http://localhost:5173](http://localhost:5173) and add the folder with your MP3, WAV or FLAC files. Songs can be played at once; mixing gets better when their analysis is done, which takes a few seconds per song. The songs you play and those up next are analyzed first.

**Updating**: stop the backend before starting the new version. The database is backed up and upgraded on the next start.

---

## Troubleshooting

| Problem | What to do |
|---|---|
| "AutoMix AI is already running with this library" | Another backend is still running. Press Ctrl+C in its terminal, then start again. |
| Songs stopped playing after an update | An older backend is still running. Stop it and start the new one. |
| The backend closes without an error while analyzing a song | Saved compiled code may be damaged. Stop the backend, and run in `backend`: `Get-ChildItem .venv\Lib\site-packages\librosa -Recurse -Include *.nbi,*.nbc \| Remove-Item` |
| Songs show a coloured tile instead of their cover | The file may not contain one. If no song shows a cover, run `pip install -r requirements.txt` in `backend`, and restart the backend. |
| A song says "File not found" | Its file was moved, deleted, or is on a drive that is not connected. Connect it or add its new folder, then choose *Scan again* in Settings. |
| You need an earlier database | See [Upgrading the database](docs/ARCHITECTURE.md#upgrading-the-database). |

---

## Checks

```powershell
.\scripts\run_tests.ps1
```

This runs the backend tests, and the frontend lint, tests and build. GitHub runs the same checks on every push.

---

## Documentation

- [Architecture](docs/ARCHITECTURE.md): how the parts fit together, database upgrades
- [Audio engine](docs/AUDIO_ENGINE.md): how mixes are planned and played, and how accurate the analysis is
- [API](docs/API.md)
- [Testing](docs/TESTING.md)
- [Roadmap](docs/DEVELOPMENT_ROADMAP.md): what is done, and what could come next
- [Project report](docs/PROJECT_REPORT.md): the audit, what changed, and the known limits
- [Third-party work](THIRD_PARTY.md): what was adapted from other projects

Built with FastAPI, SQLAlchemy, SQLite, librosa and scikit-learn; React, TypeScript, Vite, Tailwind CSS, Zustand and Web Audio.

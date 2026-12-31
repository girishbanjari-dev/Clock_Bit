# AutoMix AI — Frontend

React, TypeScript, Vite, Tailwind CSS and Zustand, with a Web Audio engine.

| Folder | What is in it |
|---|---|
| `src/audio/` | Decks, crossfader, beat lock, effects, limiter, mix preview |
| `src/stores/` | Player, library, playlists and interface state |
| `src/components/`, `src/pages/` | The interface |
| `src/hooks/`, `src/utils/`, `src/services/` | Shared behaviour, helpers, and the API client |
| `tests/` | Tests for the engine and helpers, on Node's own test runner |

```powershell
npm install
npm run dev
```

```powershell
npm run lint; npm test; npm run build
```

How the engine works is described in [docs/AUDIO_ENGINE.md](../docs/AUDIO_ENGINE.md).

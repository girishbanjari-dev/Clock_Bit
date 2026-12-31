# AutoMix AI — API Reference

Base URL: `http://localhost:8000/api`

Interactive Swagger Docs: `http://localhost:8000/docs`

---

## Health & System

### `GET /api/health`
Check application health status and backend version.

**Response (200 OK):**
```json
{
  "status": "healthy",
  "version": "0.1.0",
  "app_name": "AutoMix AI",
  "timestamp": "2026-11-20T19:40:00Z"
}
```

### `GET /api/status`
How much background work is left: imported songs still to be analyzed, and songs being upgraded after an update. Everything is 0 when nothing is running.

```json
{ "analyzing": 2, "preparing": { "done": 43, "total": 99 } }
```

---

## Tracks

### `POST /api/tracks/import`
Upload and import a local audio track (`.mp3`, `.wav`, `.flac`).

- **Content-Type**: `multipart/form-data`
- **Body**: `file` (binary)
- **Features**: Automatic SHA-256 deduplication, file size validation (max 50 MB), metadata extraction.

**Response (201 Created):**
```json
{
  "message": "Track 'Song Title' imported successfully.",
  "track": {
    "id": 1,
    "title": "Song Title",
    "artist": null,
    "album": null,
    "file_path": "...",
    "duration": null,
    "format": "mp3",
    "file_size": 8452104,
    "file_hash": "a1b2c3...",
    "created_at": "2026-11-20T19:40:00Z",
    "updated_at": "2026-11-20T19:40:00Z"
  }
}
```

### `GET /api/tracks`
List all tracks in the library with optional search, filtering, and pagination.

- **Query Parameters**:
  - `search` (string, optional): Search title or artist
  - `format` (string, optional): Filter by format (`mp3`, `wav`, `flac`)
  - `skip` (int, default 0): Offset
  - `limit` (int, default 50, max 200): Limit

### `GET /api/tracks/{id}`
Retrieve details for a single track.

### `DELETE /api/tracks/{id}`
Delete a track record and its physical audio file from storage.

---

## Playlists

### `POST /api/playlists`
Create a new playlist.

**Body:**
```json
{
  "name": "House Warmup",
  "description": "Upbeat progressive tracks"
}
```

### `GET /api/playlists`
List all playlists.

### `GET /api/playlists/{id}`
Get a playlist with its ordered list of tracks.

### `POST /api/playlists/{id}/tracks`
Add a track to a playlist.

**Body:**
```json
{
  "track_id": 1,
  "position": 1
}
```

### `DELETE /api/playlists/{id}`
Delete a playlist.

---

## Analysis

### `POST /api/tracks/{id}/analyze`
Queue acoustic analysis (BPM, beat grid, musical key, energy profiles, phrase structure, vocal activity) for a track.

### `POST /api/tracks/analyze-first`
Move songs to the front of the analysis queue: `{"track_ids": [3, 7]}`, the most urgent one first. The app sends what plays now and the next five songs.

### `GET /api/tracks/{id}/analysis`
Get full acoustic intelligence analysis results for a track.

### `GET /api/tracks/{id}/waveform`
Get normalized peak audio waveform data for frontend visual scrubbing.

---

### `GET /api/tracks/{id}/deck`
Everything a DJ deck draws: a waveform with 50 points a second for bass, middle and treble (one byte per point, as base64), the beat grids, the sections, and when the song is sung. Beats, sections and vocals are empty until the song has been analyzed.

### `GET /api/tracks/{id}/cover?size=small`
The album cover inside the audio file as JPEG, `small` (144 px) or `large` (720 px). 404 if there is none. Tracks carry the cover's main colour as `cover_color`: `#rrggbb`, an empty string without a cover, or null if it was not looked for yet.

### `GET /api/tracks/{id}/clip?start=…&length=…&follows=…`
Up to 20 s of a song as WAV that repeats without a click. With `follows`, a position in the song, it is held to the level heard there.

### `GET /api/tracks/{id}/levels`
The song's loudness (LUFS), its peak, and the gain that evens it out with the others.

---

## Transitions & DJ Intelligence

### `POST /api/transitions/plan`
Compute an intelligent DJ transition plan between two tracks with 5-factor scoring, Camelot harmonic alignment, tempo pitch stretching, and sample-accurate EQ curves.

- **Body:**
```json
{
  "from_track_id": 1,
  "to_track_id": 2,
  "style": "balanced",
  "target_duration": 8,
  "beat_matching": true,
  "bass_management": true,
  "vocal_protection": true
}
```

Leave out `target_duration` to let AutoMix choose. The answer names the `transition_type`, where it starts in both songs, the tempos to glide between, and the volume, EQ, filter and echo moves. See [Audio engine](AUDIO_ENGINE.md#2-transitions).

### `GET /api/transitions/recommendations/{track_id}`
Rank all library tracks by harmonic and BPM compatibility with the specified active track.

### `POST /api/transitions/history`
Log an executed automated transition event with scores, durations, and user ratings.

### `PATCH /api/transitions/history/{id}`
Rate a transition that was played, from 1 to 5, or `null` to take the rating back. The app sends 5 for thumbs up and 1 for thumbs down.

### `GET /api/transitions/history`
Retrieve recent transition execution logs and mixing metrics.

### `POST /api/transitions/smart-shuffle`
Intelligently sequences queue and playlist tracks one song after another, by tempo (25%), key (20%), energy (20%), how good the planned mix would be (20%), overlapping vocals (10%) and variety of artists (5%), with some chance so the order differs each time. Mixes are planned for the first 100 places; tempo, key and energy decide the rest.

- **Body:**
```json
{
  "current_track_id": 1,
  "track_ids": [2, 3, 4, 5],
  "recent_track_ids": [10, 11],
  "energy_preference": "balanced",
  "diversity_level": "balanced",
  "transition_duration": 8
}
```
- **Response (200 OK):**
```json
{
  "ordered_tracks": [
    {
      "track_id": 3,
      "title": "Song Title",
      "artist": "Artist Name",
      "bpm": 124.0,
      "camelot_key": "9B",
      "compatibility_score": 94.5,
      "reason": "Adjacent Camelot Step (122 → 124 BPM)",
      "bpm_difference": 2.0,
      "harmonic_relationship": "Adjacent Camelot Step",
      "planned_duration": 8.0,
      "explanation": "Harmonic match on 9B, BPM delta +2.0, balanced energy progression"
    }
  ]
}
```

---

## Music Folders

Requests from other websites are refused.

| Endpoint | What it does |
|---|---|
| `GET /api/folders` | The folders, the running or latest scan, and how much space copies take |
| `POST /api/folders` | Add a folder: `{"path": "D:\\Music"}`. Its songs are played from there |
| `POST /api/folders/files` | Add single songs: `{"paths": [...]}` |
| `POST /api/folders/choose` | Show the system's window for choosing a `folder` or `files` (`{"kind": "folder"}`), and return the paths |
| `POST /api/folders/scan` | Look for new, changed, moved and missing songs |
| `DELETE /api/folders/{id}` | Take a folder and its songs out of the library. The files stay |
| `DELETE /api/folders/copies` | Delete AutoMix's copies of songs that are played from an identical original |

Tracks carry `linked` (played from the user's own file) and `missing` (that file can't be found). Deleting a linked track leaves its file alone.

---

## Lyrics & Karaoke Sync

### `GET /api/lyrics/track/{track_id}`
Retrieve synchronized lyrics for a local track. Automatically queries local database cache first; if not found, looks for an `.lrc` file beside the song, then queries LRCLIB, and then lrcmux if LRCLIB has no timed lyrics. LRCLIB is an open-source database (`https://lrclib.net`) using exact signature matching (title, artist, album, duration), parses standard LRC and word-level karaoke, and caches the result.

- **Query Parameters**:
  - `force_refresh` (bool, default `false`): Look the lyrics up again, bypassing the cache.

- **Response (200 OK):**
```json
{
  "track_id": 1,
  "provider": "lrclib",
  "provider_record_id": 123456,
  "title": "Bohemian Rhapsody",
  "artist": "Queen",
  "album": "A Night at the Opera",
  "duration": 354.0,
  "plain_lyrics": "Is this the real life?\nIs this just fantasy?...",
  "synced_lyrics": "[00:12.50]Is this the real life?\n[00:16.20]Is this just fantasy?...",
  "lines": [
    {
      "time": 12.5,
      "text": "Is this the real life?",
      "words": [
        { "time": 12.5, "text": "Is" },
        { "time": 13.0, "text": "this" },
        { "time": 13.5, "text": "the" },
        { "time": 14.0, "text": "real" },
        { "time": 14.5, "text": "life?" }
      ]
    }
  ],
  "language": "en",
  "has_synced": true,
  "has_word_sync": true,
  "fetch_status": "success",
  "last_fetched": "2026-11-20T18:00:00Z",
  "instrumental": false,
  "source": "lrclib"
}
```

### `GET /api/lyrics/search`
Search LRCLIB open-source database by custom query.

- **Query Parameters**:
  - `q` (string, required): Free-text search query (e.g. `Queen Bohemian Rhapsody`).

- **Response (200 OK):**
Array of matching LRCLIB records with `id`, `trackName`, `artistName`, `albumName`, `duration`, `syncedLyrics`, `plainLyrics`, `instrumental`.

### `POST /api/lyrics/save`
Manually link or update custom lyrics for a track.

- **Body:**
```json
{
  "track_id": 1,
  "plain_lyrics": "Line 1\nLine 2",
  "synced_lyrics": "[00:10.00]Line 1\n[00:20.00]Line 2",
  "instrumental": false
}
```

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

## Analysis (Phase 3 Stub)

### `POST /api/tracks/{id}/analyze`
Queue acoustic analysis (BPM, beat grid, key, energy) for a track.

### `GET /api/tracks/{id}/analysis`
Get analysis results for a track.

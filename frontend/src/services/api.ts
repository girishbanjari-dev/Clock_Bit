import axios from 'axios';
import type {
  BackgroundStatus,
  Track,
  Playlist,
  CreatePlaylistPayload,
  TrackListResponse,
  PlaylistListResponse,
  WaveformResponse,
  DeckView,
  TransitionPlan,
  TransitionPlanRequest,
  CompatibilityItem,
  TransitionHistoryItem,
  SmartShuffleResponse,
  LyricsMatch,
  MusicFolders,
  LyricsResponse,
} from '../types';

const api = axios.create({
  baseURL: '/api',
  headers: { 'Content-Type': 'application/json' },
});

/** A sentence the user can act on, from the API's own explanation when there is one. */
export function errorMessage(err: unknown): string {
  if (axios.isAxiosError(err)) {
    const detail: unknown = err.response?.data?.detail;
    if (typeof detail === 'string') return detail;
    if (!err.response || err.response.status >= 502) return 'The AutoMix server is not responding.';
  }
  return 'Something went wrong. Please try again.';
}

function normalizeTrack(raw: Track): Track {
  return {
    ...raw,
    filePath: raw.filePath || raw.file_path || '',
    fileSize: raw.fileSize ?? raw.file_size ?? 0,
    fileHash: raw.fileHash || raw.file_hash || '',
    coverColor: raw.coverColor || raw.cover_color || null,
    duration: raw.duration ?? 0,
    artist: raw.artist || 'Unknown Artist',
    album: raw.album || 'Unknown Album',
    createdAt: raw.createdAt || raw.created_at || '',
    updatedAt: raw.updatedAt || raw.updated_at || '',
    bpm: raw.bpm ?? null,
    musicalKey: raw.musicalKey || raw.musical_key || null,
    energy: raw.energy ?? null,
    analysisStatus: raw.analysisStatus || raw.analysis_status || null,
  };
}

export async function getBackgroundStatus(): Promise<BackgroundStatus> {
  const { data } = await api.get<BackgroundStatus>('/status');
  return data;
}

// ── Tracks ───────────────────────────────────────────────────────────────────

const TRACK_PAGE_SIZE = 200;

/** Every track in the library, fetched page by page. */
export async function getTracks(): Promise<Track[]> {
  const tracks: Track[] = [];
  for (;;) {
    const { data } = await api.get<TrackListResponse>('/tracks', {
      params: { skip: tracks.length, limit: TRACK_PAGE_SIZE },
    });
    tracks.push(...data.tracks.map(normalizeTrack));
    if (data.tracks.length === 0 || tracks.length >= data.total) return tracks;
  }
}

export async function deleteTrack(id: number): Promise<void> {
  await api.delete(`/tracks/${id}`);
}

// ── Music folders ────────────────────────────────────────────────────────────

export async function getMusicFolders(): Promise<MusicFolders> {
  const { data } = await api.get<MusicFolders>('/folders');
  return data;
}

/**
 * Let the user choose in the system's own window; a web page can't learn where a file is.
 * @returns Full paths, or none if the window was closed.
 */
export async function chooseMusic(kind: 'folder' | 'files'): Promise<string[]> {
  const { data } = await api.post<{ paths: string[] }>('/folders/choose', { kind });
  return data.paths;
}

export async function addMusicFolder(path: string): Promise<void> {
  await api.post('/folders', { path });
}

export async function addMusicFiles(paths: string[]): Promise<void> {
  await api.post('/folders/files', { paths });
}

export async function scanMusicFolders(): Promise<void> {
  await api.post('/folders/scan', {});
}

/** @returns How many songs left the library. */
export async function removeMusicFolder(id: number): Promise<number> {
  const { data } = await api.delete<{ removed: number }>(`/folders/${id}`);
  return data.removed;
}

/** Delete copies of songs that are played from the user's own file now. */
export async function deleteSpareCopies(): Promise<{ count: number; bytes: number }> {
  const { data } = await api.delete<{ count: number; bytes: number }>('/folders/copies');
  return data;
}

// ── Playlists ────────────────────────────────────────────────────────────────

export async function createPlaylist(payload: CreatePlaylistPayload): Promise<Playlist> {
  const { data } = await api.post<Playlist>('/playlists', payload);
  return data;
}

export async function getPlaylists(): Promise<Playlist[]> {
  const { data } = await api.get<PlaylistListResponse>('/playlists', { params: { limit: 200 } });
  return data.playlists || [];
}

export async function getPlaylist(id: number): Promise<Playlist> {
  const { data } = await api.get<Omit<Playlist, 'tracks'> & { tracks: { track: Track }[] }>(
    `/playlists/${id}`
  );
  return {
    ...data,
    track_count: data.tracks.length,
    tracks: data.tracks.map((entry) => normalizeTrack(entry.track)),
  };
}

export async function addTrackToPlaylist(playlistId: number, trackId: number): Promise<void> {
  await api.post(`/playlists/${playlistId}/tracks`, { track_id: trackId });
}

export async function removeTrackFromPlaylist(playlistId: number, trackId: number): Promise<void> {
  await api.delete(`/playlists/${playlistId}/tracks/${trackId}`);
}

export async function deletePlaylist(id: number): Promise<void> {
  await api.delete(`/playlists/${id}`);
}

// ── Analysis ─────────────────────────────────────────────────────────────────

export async function analyzeTrack(id: number): Promise<{ message: string }> {
  const { data } = await api.post<{ message: string }>(`/tracks/${id}/analyze`);
  return data;
}

/** Have songs that are about to be played analyzed before the others. */
export async function analyzeFirst(trackIds: number[]): Promise<void> {
  await api.post('/tracks/analyze-first', { track_ids: trackIds });
}

export async function getWaveform(trackId: number): Promise<WaveformResponse> {
  const { data } = await api.get<WaveformResponse>(`/tracks/${trackId}/waveform`);
  return data;
}

const fromBase64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

export async function getDeckView(trackId: number): Promise<DeckView> {
  const { data } = await api.get<
    Pick<DeckView, 'grids' | 'sections' | 'vocals'> & Record<'low' | 'mid' | 'high', string> & { points_per_second: number }
  >(`/tracks/${trackId}/deck`);
  return {
    trackId,
    pointsPerSecond: data.points_per_second,
    low: fromBase64(data.low),
    mid: fromBase64(data.mid),
    high: fromBase64(data.high),
    grids: data.grids,
    sections: data.sections,
    vocals: data.vocals,
  };
}

// ── Transitions ──────────────────────────────────────────────────────────────

export async function planTransition(payload: TransitionPlanRequest): Promise<TransitionPlan> {
  const { data } = await api.post<TransitionPlan>('/transitions/plan', payload);
  return data;
}

export async function getTrackRecommendations(trackId: number, limit = 8): Promise<CompatibilityItem[]> {
  const { data } = await api.get<CompatibilityItem[]>(`/transitions/recommendations/${trackId}`, {
    params: { limit },
  });
  return data;
}

export async function recordTransitionHistory(payload: {
  from_track_id: number;
  to_track_id: number;
  transition_score?: number | null;
  transition_duration?: number | null;
  transition_type?: string | null;
  user_rating?: number | null;
}): Promise<TransitionHistoryItem> {
  const { data } = await api.post<TransitionHistoryItem>('/transitions/history', payload);
  return data;
}

export async function getTransitionHistory(limit = 20): Promise<TransitionHistoryItem[]> {
  const { data } = await api.get<TransitionHistoryItem[]>('/transitions/history', {
    params: { limit },
  });
  return data;
}

/** Rate a transition that was played; null takes the rating back. */
export async function rateTransition(id: number, rating: number | null): Promise<TransitionHistoryItem> {
  const { data } = await api.patch<TransitionHistoryItem>(`/transitions/history/${id}`, { user_rating: rating });
  return data;
}

export async function getSmartShuffleOrder(
  currentTrackId: number | null,
  trackIds: number[],
  options?: {
    recent_track_ids?: number[];
    energy_preference?: string;
    diversity_level?: string;
    transition_duration?: number;
  }
): Promise<SmartShuffleResponse> {
  const { data } = await api.post<SmartShuffleResponse>('/transitions/smart-shuffle', {
    current_track_id: currentTrackId,
    track_ids: trackIds,
    recent_track_ids: options?.recent_track_ids || [],
    energy_preference: options?.energy_preference || 'balanced',
    diversity_level: options?.diversity_level || 'balanced',
    transition_duration: options?.transition_duration || 8.0,
  });
  return data;
}

// ── Lyrics ───────────────────────────────────────────────────────────────────

/** Gain in dB that makes a song as loud as the others. */
export async function getTrackTrim(trackId: number): Promise<number> {
  const { data } = await api.get<{ trim_db: number }>(`/tracks/${trackId}/levels`);
  return data.trim_db;
}

export async function getTrackLyrics(trackId: number, forceRefresh = false): Promise<LyricsResponse> {
  const { data } = await api.get<LyricsResponse>(`/lyrics/track/${trackId}`, {
    params: { force_refresh: forceRefresh },
    // The server may ask two providers, one of them with several searches
    timeout: 25000,
  });
  return data;
}

export async function searchLyrics(query: string): Promise<LyricsMatch[]> {
  const { data } = await api.get<LyricsMatch[]>('/lyrics/search', {
    params: { q: query },
    timeout: 7000,
  });
  return data;
}

export async function saveCustomLyrics(payload: {
  track_id: number;
  plain_lyrics?: string;
  synced_lyrics?: string;
  instrumental?: boolean;
}): Promise<LyricsResponse> {
  const { data } = await api.post<LyricsResponse>('/lyrics/save', payload);
  return data;
}



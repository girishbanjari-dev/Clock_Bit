import axios from 'axios';
import type {
  Track,
  TrackAnalysis,
  Playlist,
  CreatePlaylistPayload,
  HealthResponse,
  TrackListResponse,
  TrackImportResponse,
  PlaylistListResponse,
  WaveformResponse,
  TransitionPlan,
  TransitionPlanRequest,
  CompatibilityItem,
  TransitionHistoryItem,
  SmartShuffleResponse,
  LyricsResponse,
} from '../types';

const api = axios.create({
  baseURL: '/api',
  headers: { 'Content-Type': 'application/json' },
});

function normalizeTrack(raw: Track): Track {
  return {
    ...raw,
    filePath: raw.filePath || raw.file_path || '',
    fileSize: raw.fileSize ?? raw.file_size ?? 0,
    fileHash: raw.fileHash || raw.file_hash || '',
    duration: raw.duration ?? 0,
    artist: raw.artist || 'Unknown Artist',
    album: raw.album || 'Unknown Album',
    createdAt: raw.createdAt || raw.created_at || '',
    updatedAt: raw.updatedAt || raw.updated_at || '',
    bpm: raw.bpm ?? null,
    musicalKey: raw.musicalKey || raw.musical_key || null,
    energy: raw.energy ?? null,
    analysisStatus: raw.analysisStatus || raw.analysis_status || 'pending',
  };
}

// ── Health ───────────────────────────────────────────────────────────────────

export async function getHealth(): Promise<HealthResponse> {
  const { data } = await api.get<HealthResponse>('/health');
  return data;
}

// ── Tracks ───────────────────────────────────────────────────────────────────

export async function importTrack(file: File): Promise<Track> {
  const form = new FormData();
  form.append('file', file);
  const { data } = await api.post<TrackImportResponse>('/tracks/import', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return normalizeTrack(data.track);
}

export async function getTracks(search?: string): Promise<Track[]> {
  const { data } = await api.get<TrackListResponse>('/tracks', {
    params: search ? { search } : undefined,
  });
  return (data.tracks || []).map(normalizeTrack);
}

export async function getTrack(id: number): Promise<Track> {
  const { data } = await api.get<Track>(`/tracks/${id}`);
  return normalizeTrack(data);
}

export async function deleteTrack(id: number): Promise<void> {
  await api.delete(`/tracks/${id}`);
}

// ── Playlists ────────────────────────────────────────────────────────────────

export async function createPlaylist(payload: CreatePlaylistPayload): Promise<Playlist> {
  const { data } = await api.post<Playlist>('/playlists', payload);
  return data;
}

export async function getPlaylists(): Promise<Playlist[]> {
  const { data } = await api.get<PlaylistListResponse>('/playlists');
  return data.playlists || [];
}

export async function getPlaylist(id: number): Promise<Playlist> {
  const { data } = await api.get<Playlist>(`/playlists/${id}`);
  return data;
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

export async function getTrackAnalysis(id: number): Promise<TrackAnalysis> {
  const { data } = await api.get<TrackAnalysis>(`/tracks/${id}/analysis`);
  return data;
}

export async function getWaveform(trackId: number): Promise<WaveformResponse> {
  const { data } = await api.get<WaveformResponse>(`/tracks/${trackId}/waveform`);
  return data;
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

export async function getTrackLyrics(trackId: number, forceRefresh = false): Promise<LyricsResponse> {
  const { data } = await api.get<LyricsResponse>(`/lyrics/track/${trackId}`, {
    params: { force_refresh: forceRefresh },
    timeout: 7000,
  });
  return data;
}

export async function searchLyrics(query: string): Promise<any[]> {
  const { data } = await api.get<any[]>('/lyrics/search', {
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



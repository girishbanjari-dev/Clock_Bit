// ── Track Types ──────────────────────────────────────────────────────────────

export interface Track {
  id: number;
  title: string;
  artist?: string | null;
  album?: string | null;
  file_path?: string;
  filePath?: string;
  duration?: number | null;
  format: string;
  file_size?: number;
  fileSize?: number;
  file_hash?: string;
  fileHash?: string;
  created_at?: string;
  updated_at?: string;
  createdAt?: string;
  updatedAt?: string;
  bpm?: number | null;
  musical_key?: string | null;
  musicalKey?: string | null;
  energy?: number | null;
  analysis_status?: string | null;
  analysisStatus?: string | null;
}

export interface WaveformResponse {
  track_id: number;
  duration: number;
  num_peaks: number;
  peaks: number[];
}

export interface TrackListResponse {
  tracks: Track[];
  total: number;
}

export interface TrackImportResponse {
  message: string;
  track: Track;
}

export interface PlaylistListResponse {
  playlists: Playlist[];
  total: number;
}

export interface TrackAnalysis {
  id: number;
  trackId: number;
  bpm: number;
  musicalKey: string;
  keyConfidence: number;
  energy: number;
  analysisStatus: AnalysisStatus;
}

export type AnalysisStatus = 'pending' | 'processing' | 'completed' | 'failed';

// ── Playlist Types ───────────────────────────────────────────────────────────

export interface Playlist {
  id: number;
  name: string;
  description: string;
  tracks: Track[];
  createdAt: string;
  updatedAt: string;
}

export interface CreatePlaylistPayload {
  name: string;
  description: string;
}

// ── Playback Types ───────────────────────────────────────────────────────────

export interface PlaybackState {
  currentTrack: Track | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
}

export type PlayerMode = 'normal' | 'smart-mix' | 'ai-dj';

// ── API Types ────────────────────────────────────────────────────────────────

export interface HealthResponse {
  status: string;
  version: string;
  timestamp: string;
}

export interface Notification {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info' | 'warning';
  createdAt: number;
}

export type ActiveView = 'dashboard' | 'library' | 'playlists' | 'automix' | 'settings';

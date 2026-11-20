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

// ── Transition Types ──────────────────────────────────────────────────────────

export interface TransitionScoreBreakdown {
  bpm_score: number;
  harmonic_score: number;
  phrase_score: number;
  energy_score: number;
  vocal_score: number;
}

export interface EQDeckSettings {
  low: number;
  mid: number;
  high: number;
}

export interface EQAutomationPoint {
  time_offset: number;
  deck_a: EQDeckSettings;
  deck_b: EQDeckSettings;
}

export interface TransitionPlan {
  from_track_id: number;
  from_track_title: string;
  from_track_artist?: string | null;
  to_track_id: number;
  to_track_title: string;
  to_track_artist?: string | null;
  overall_score: number;
  rating: 'EXCELLENT' | 'GREAT' | 'GOOD' | 'FAIR' | 'POOR';
  scores: TransitionScoreBreakdown;
  transition_type: string;
  eq_strategy: string;
  duration: number;
  outgoing_start_cue: number;
  incoming_start_cue: number;
  tempo_adjustment: number;
  camelot_outgoing: string;
  camelot_incoming: string;
  eq_automation: EQAutomationPoint[];
  recommendations: string[];
}

export interface TransitionPlanRequest {
  from_track_id: number;
  to_track_id: number;
  style?: 'smooth' | 'balanced' | 'energetic';
  target_duration?: number;
  bass_management?: boolean;
  vocal_protection?: boolean;
}

export interface CompatibilityItem {
  track_id: number;
  title: string;
  artist?: string | null;
  bpm?: number | null;
  camelot_key?: string | null;
  energy?: number | null;
  overall_score: number;
  rating: string;
  tempo_adjustment: number;
  recommendation: string;
}

export interface TransitionHistoryItem {
  id: number;
  from_track_id: number;
  from_track_title: string;
  to_track_id: number;
  to_track_title: string;
  transition_score?: number | null;
  transition_duration?: number | null;
  transition_type?: string | null;
  user_rating?: number | null;
  created_at: string;
}


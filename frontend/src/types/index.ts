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
  /** Played from the user's own file instead of a copy, and whether that can't be found right now. */
  linked?: boolean;
  missing?: boolean;
  /** Main colour of the album cover; null if the file has none. */
  coverColor?: string | null;
  cover_color?: string | null;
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
  smartShuffleScore?: number | null;
  smartShuffleReason?: string | null;
}

/** Where the library's songs are. */
export interface MusicFolders {
  folders: { id: number; path: string; song_count: number; available: boolean }[];
  /** The running search through the folders, or the result of the last one. */
  scan: {
    running: boolean;
    done: number;
    total: number;
    added: number;
    linked: number;
    unsupported: number;
    unreadable: number;
    too_long: number;
  };
  /** Copies that AutoMix keeps, and those it no longer needs. */
  copies: { count: number; bytes: number; spare_count: number; spare_bytes: number };
}

/** Lyrics offered by LRCLIB for a search. */
export interface LyricsMatch {
  id: number;
  trackName: string;
  artistName: string;
  duration?: number | null;
  instrumental?: boolean;
  plainLyrics?: string | null;
  syncedLyrics?: string | null;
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

export interface PlaylistListResponse {
  playlists: Playlist[];
  total: number;
}

export type AnalysisStatus = 'pending' | 'processing' | 'completed' | 'failed';

// ── Playlist Types ───────────────────────────────────────────────────────────

export interface Playlist {
  id: number;
  name: string;
  description: string | null;
  track_count: number;
  tracks: Track[];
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

export type PlayerMode = 'normal' | 'assisted' | 'smart-mix' | 'ai-dj';

export type MixingStyle = 'smooth' | 'balanced' | 'energetic';

// ── API Types ────────────────────────────────────────────────────────────────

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

/** Background work left on the server; everything is 0 when there is none. */
export interface BackgroundStatus {
  /** New songs waiting for analysis. */
  analyzing: number;
  /** The search through the music folders, while there is one. */
  scanning?: { done: number; total: number } | null;
  /** Songs being brought up to date after an update. */
  preparing: { done: number; total: number };
}

/** Evenly spaced beats, four to the bar, valid between two times. */
export interface BeatGrid {
  start: number;
  end: number;
  bpm: number;
  downbeat: number;
}

export interface SongSection {
  start: number;
  end: number;
  label: string;
  energy: number;
}

/** Everything a deck draws. */
export interface DeckView {
  trackId: number;
  pointsPerSecond: number;
  /** Peak levels from 0 to 255. */
  low: Uint8Array;
  mid: Uint8Array;
  high: Uint8Array;
  grids: BeatGrid[];
  sections: SongSection[];
  /** When someone is singing, as [start, end]. */
  vocals: [number, number][];
}

export interface FilterAutomationPoint {
  time_offset: number;
  deck_a: number;
  deck_b: number;
}

export type TransitionType = 'bass_swap' | 'filter' | 'breakdown' | 'echo' | 'loop' | 'soft_fade';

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
  transition_type: TransitionType;
  fade_shape: 'blend' | 'overlay' | 'cut';
  eq_strategy: string;
  duration: number;
  outgoing_start_cue: number;
  incoming_start_cue: number;
  tempo_adjustment: number;
  /** Whether both songs are locked to one beat, using the tempos below. */
  beat_matched: boolean;
  beats?: number | null;
  outgoing_bpm?: number | null;
  incoming_bpm?: number | null;
  camelot_outgoing: string;
  camelot_incoming: string;
  eq_automation: EQAutomationPoint[];
  filter_automation: FilterAutomationPoint[];
  echo?: { delay: number; lead: number } | null;
  /** Bars of the outgoing song to stay on, in seconds. */
  loop?: { start: number; length: number } | null;
  recommendations: string[];
}

export interface TransitionPlanRequest {
  from_track_id: number;
  to_track_id: number;
  style?: MixingStyle;
  target_duration?: number;
  beat_matching?: boolean;
  last_type?: string;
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

export type ShuffleMode = 'off' | 'normal' | 'smart' | 'ai-dj';

export interface ShuffleSettings {
  energy_preference: 'smooth' | 'balanced' | 'energetic';
  recent_exclusion_count: number;
  transition_duration: number;
  diversity_level: 'similarity' | 'balanced' | 'variety';
}

export interface SmartShuffleItem {
  track_id: number;
  title: string;
  artist?: string | null;
  bpm?: number | null;
  camelot_key?: string | null;
  compatibility_score: number;
  reason: string;
  bpm_difference?: number | null;
  harmonic_relationship?: string | null;
  planned_duration?: number | null;
  explanation?: string | null;
}

export interface SmartShuffleResponse {
  ordered_tracks: SmartShuffleItem[];
}

export interface LyricWord {
  time: number;
  text: string;
}

export interface LyricLine {
  time: number;
  text: string;
  words?: LyricWord[];
}

export interface LyricsResponse {
  track_id: number;
  provider: string;
  provider_record_id?: number | null;
  title: string;
  artist?: string | null;
  album?: string | null;
  duration?: number | null;
  plain_lyrics?: string | null;
  synced_lyrics?: string | null;
  lines: LyricLine[];
  language?: string | null;
  has_synced: boolean;
  has_word_sync: boolean;
  fetch_status: string;
  last_fetched?: string | null;
  instrumental: boolean;
  source: string;
}


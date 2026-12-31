import { create } from 'zustand';
import type {
  Track,
  PlayerMode,
  MixingStyle,
  TransitionPlan,
  CompatibilityItem,
  TransitionHistoryItem,
  LyricsResponse,
  ShuffleMode,
  ShuffleSettings,
} from '../types';
import { audioEngine } from '../audio/AudioEngine';
import { fitBlend, LOCK_SECONDS } from '../audio/fitBlend';
import type { CrossfadeCurve } from '../audio/CrossfadeEngine';
import { fisherYatesShuffle } from '../audio/ShuffleQueue';
import { useLibraryStore } from './useLibraryStore';
import { useUIStore } from './useUIStore';
import { loadPreferences, loadShuffleSettings, savePreferences, saveShuffleSettings } from './prefs';
import type { Preferences } from './prefs';
import {
  analyzeFirst,
  planTransition,
  rateTransition,
  getTrackRecommendations,
  recordTransitionHistory,
  getTransitionHistory,
  getSmartShuffleOrder,
  getTrackLyrics,
  getTrackTrim,
} from '../services/api';

type DeckId = 'A' | 'B';

export interface DeckState {
  id: DeckId;
  track: Track | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  playbackRate: number;
  eq: { low: number; mid: number; high: number };
  /** The deck's own volume fader, from 0 to 1. */
  volume: number;
}

interface PlayerState extends Preferences {
  // Master player state
  currentTrack: Track | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  queue: Track[];
  queueIndex: number;
  /** The queue in the order it was given, restored when shuffle is turned off. */
  originalQueue: Track[];
  playbackHistory: Track[];

  // Dual-Deck State
  activeDeckId: DeckId;
  crossfadePosition: number;
  isCrossfading: boolean;
  deckA: DeckState;
  deckB: DeckState;

  // Master actions
  play: (track?: Track, queue?: Track[]) => Promise<void>;
  pause: () => void;
  togglePlay: () => Promise<void>;
  next: () => Promise<void>;
  prev: () => Promise<void>;
  seek: (time: number) => void;
  setVolume: (v: number) => void;
  setMode: (m: PlayerMode) => void;

  // Queue actions
  playQueueTrack: (index: number) => Promise<void>;
  insertAsNextTrack: (track: Track) => Promise<void>;
  removeFromQueue: (index: number) => void;
  /** Drop a track that is being deleted from the queue and both decks. */
  forgetTrack: (trackId: number) => Promise<void>;
  /** Load the decks without playing, so the console opens ready to use. */
  primeDecks: (tracks: Track[]) => Promise<void>;

  // Dual-Deck actions
  setCrossfadePosition: (pos: number) => void;
  setDeckEQ: (deckId: DeckId, band: 'low' | 'mid' | 'high', value: number) => void;
  resetDeckEQ: (deckId: DeckId) => void;
  setDeckPlaybackRate: (deckId: DeckId, rate: number) => void;
  setDeckVolume: (deckId: DeckId, volume: number) => void;
  seekDeck: (deckId: DeckId, time: number) => void;
  syncDeckBpm: (deckId: DeckId, targetBpm: number) => void;
  loadTrackToDeck: (deckId: DeckId, track: Track) => Promise<void>;
  deckCue: (deckId: DeckId) => void;
  deckTogglePlay: (deckId: DeckId) => Promise<void>;

  // Intelligent transitions
  transitionPlan: TransitionPlan | null;
  isPlanning: boolean;
  recommendations: CompatibilityItem[];
  transitionHistory: TransitionHistoryItem[];
  /** Mix into the staged track, following the plan when there is one. */
  startTransition: (maxDuration?: number) => Promise<void>;
  fetchTransitionPlan: () => Promise<void>;
  fetchRecommendations: () => Promise<void>;
  fetchTransitionHistory: () => Promise<void>;
  /** Rate a mix that was played: 5 for good, 1 for bad, null to take it back. */
  rateMix: (historyId: number, rating: number | null) => Promise<void>;

  // Preview
  isPreviewing: boolean;
  /** Listen to the planned mix without losing your place, or stop listening. */
  togglePreview: () => Promise<void>;

  // Assisted mode
  /** The pair of songs the listener has agreed to mix, as mixKey() gives it. */
  approvedMix: string | null;
  setMixApproved: (approved: boolean) => void;
  /** Line a suggested song up next and agree to mix into it. */
  chooseNext: (track: Track) => Promise<void>;
  setBassManagement: (v: boolean) => void;
  setVocalProtection: (v: boolean) => void;
  setBeatMatching: (v: boolean) => void;
  setEvenLoudness: (v: boolean) => void;
  /** Set a fixed blend length, or 'auto' to fit each pair of songs. */
  setTransitionDuration: (d: number | 'auto') => void;
  setMixingStyle: (style: MixingStyle) => void;
  setCrossfadeCurve: (curve: CrossfadeCurve) => void;

  // Shuffle
  shuffleMode: ShuffleMode;
  shuffleSettings: ShuffleSettings;
  setShuffleMode: (mode: ShuffleMode) => Promise<void>;
  toggleSmartShuffle: () => Promise<void>;
  reshuffleFromCurrent: () => Promise<void>;
  updateShuffleSettings: (settings: Partial<ShuffleSettings>) => void;

  // Synced Lyrics
  currentLyrics: LyricsResponse | null;
  loadingLyrics: boolean;
  lyricsTrackId: number | null;
  lyricsError: string | null;
  fetchCurrentTrackLyrics: (forceRefresh?: boolean) => Promise<void>;
  setCurrentLyrics: (lyrics: LyricsResponse) => void;
}

/** A skipped-to track mixes in quickly instead of over the full planned blend. */
const SKIP_CROSSFADE_SECONDS = 4;
/** AI DJ will not pick anything heard this recently while alternatives exist. */
const AI_DJ_MEMORY = 20;
const HISTORY_LIMIT = 50;
/** Give up instead of racing through a queue whose files are all missing. */
const MAX_CONSECUTIVE_FAILURES = 5;
const FLAT_EQ = { low: 0, mid: 0, high: 0 };

const otherDeck = (id: DeckId): DeckId => (id === 'A' ? 'B' : 'A');

const isSmart = (mode: ShuffleMode) => mode === 'smart' || mode === 'ai-dj';

function emptyDeck(id: DeckId): DeckState {
  return { id, track: null, isPlaying: false, currentTime: 0, duration: 0, playbackRate: 1.0, eq: FLAT_EQ, volume: 1 };
}

/** The outgoing (active) and incoming decks. */
export function selectDecks(s: Pick<PlayerState, 'activeDeckId' | 'deckA' | 'deckB'>) {
  return s.activeDeckId === 'A'
    ? { outgoing: s.deckA, incoming: s.deckB }
    : { outgoing: s.deckB, incoming: s.deckA };
}

/** Identifies the mix between the two loaded songs, or null if there is none. */
export function mixKey(s: Pick<PlayerState, 'activeDeckId' | 'deckA' | 'deckB'>): string | null {
  const { outgoing, incoming } = selectDecks(s);
  return outgoing.track && incoming.track ? `${outgoing.track.id}>${incoming.track.id}` : null;
}

const notifyError = (message: string) =>
  useUIStore.getState().addNotification({ message, type: 'error' });

export const usePlayerStore = create<PlayerState>((set, get) => {
  // Each token identifies the newest request of its kind, so late answers are dropped
  let playToken = 0;
  let planToken = 0;
  let recommendationRequest: { trackId: number; done: Promise<void> } | null = null;
  let lyricsToken = 0;
  let consecutiveFailures = 0;
  const trims = new Map<number, number>();
  /** How the last mix was made, so the next one can differ. */
  let lastMixType: string | undefined;
  let loopPiece: { key: string; audio: AudioBuffer } | null = null;

  const loopKey = (plan: TransitionPlan) => 
    [plan.from_track_id, plan.loop?.start, plan.loop?.length, plan.outgoing_start_cue].join('|');

  const loopPieceFor = (plan: TransitionPlan | null) =>
    plan?.loop && loopPiece?.key === loopKey(plan) ? loopPiece.audio : null;

  /** Have the bars of a planned loop ready before they are needed. */
  const loadLoop = async (plan: TransitionPlan) => {
    if (!plan.loop || loopPieceFor(plan)) return;
    try {
      const audio = await audioEngine.loadClip(
        plan.from_track_id,
        plan.loop.start,
        plan.loop.length,
        plan.outgoing_start_cue
      );
      loopPiece = { key: loopKey(plan), audio };
    } catch (err) {
      console.warn('The loop is unavailable, so the songs are mixed without it:', err);
    }
  };
  const lyricsRequests = new Map<number, Promise<LyricsResponse>>();
  /** Songs whose lyrics the server already has, or knows not to exist. */
  const lyricsLookedUp = new Set<number>();

  const patchDeck = (id: DeckId, patch: Partial<DeckState>) =>
    set((s) => (id === 'A' ? { deckA: { ...s.deckA, ...patch } } : { deckB: { ...s.deckB, ...patch } }));

  /** Gain in dB that brings a song to the common loudness. */
  const getTrim = async (track: Track): Promise<number> => {
    if (!get().evenLoudness) return 0;
    let trim = trims.get(track.id);
    if (trim === undefined) {
      try {
        trim = await getTrackTrim(track.id);
        trims.set(track.id, trim);
      } catch (err) {
        console.warn('Loudness is unavailable, so the song plays as it is:', err);
      }
    }
    return trim ?? 0;
  };

  const levelDeck = async (id: DeckId, track: Track) => {
    const trim = await getTrim(track);
    const deck = audioEngine.getDeck(id);
    // The deck may have been given another song in the meantime
    if (deck.currentTrack?.id !== track.id) return;
    deck.setTrim(trim);
  };

  const loadDeck = async (id: DeckId, track: Track) => {
    patchDeck(id, { track, currentTime: 0, duration: track.duration ?? 0, playbackRate: 1.0, volume: 1 });
    // A fader left down would swallow the next mix
    audioEngine.getDeck(id).setVolume(1);
    await audioEngine.getDeck(id).loadTrack(track);
    void levelDeck(id, track);
  };

  const remember = (track: Track) =>
    set((s) => ({ playbackHistory: [...s.playbackHistory, track].slice(-HISTORY_LIMIT) }));

  /** Order tracks by musical fit from the anchor; anything unranked goes last. */
  const smartOrder = async (anchor: Track, tracks: Track[]): Promise<Track[]> => {
    const { shuffleSettings, playbackHistory } = get();
    const { ordered_tracks } = await getSmartShuffleOrder(
      anchor.id,
      tracks.map((t) => t.id),
      {
        recent_track_ids: playbackHistory.slice(-shuffleSettings.recent_exclusion_count).map((t) => t.id),
        energy_preference: shuffleSettings.energy_preference,
        diversity_level: shuffleSettings.diversity_level,
        transition_duration: shuffleSettings.transition_duration,
      }
    );
    const remaining = new Map(tracks.map((t) => [t.id, t]));
    const result: Track[] = [];
    for (const item of ordered_tracks) {
      const track = remaining.get(item.track_id);
      if (!track) continue;
      result.push({
        ...track,
        smartShuffleScore: item.compatibility_score,
        smartShuffleReason: item.reason,
      });
      remaining.delete(item.track_id);
    }
    return [...result, ...remaining.values()];
  };

  /** Smart-order everything after the current track. */
  const reorderUpcoming = async () => {
    const { currentTrack, queue, queueIndex } = get();
    const upcoming = queue.slice(queueIndex + 1);
    if (!currentTrack || upcoming.length === 0) return;
    try {
      const ordered = await smartOrder(currentTrack, upcoming);
      // The queue may have moved on while the server was thinking
      if (get().queue !== queue || get().queueIndex !== queueIndex) return;
      set({ queue: [...queue.slice(0, queueIndex + 1), ...ordered] });
    } catch (err) {
      console.error('Smart shuffle failed:', err);
      notifyError('Smart Shuffle is unavailable, so the queue keeps its order.');
    }
  };

  /** Let AI DJ extend a finished queue with the best match not heard recently. */
  const pickAiDjTrack = async (): Promise<Track | undefined> => {
    const { currentTrack, queue, queueIndex } = get();
    await get().fetchRecommendations();
    if (get().currentTrack?.id !== currentTrack?.id || get().queue.length > queueIndex + 1) {
      return get().queue[get().queueIndex + 1];
    }
    const recent = new Set(get().playbackHistory.slice(-AI_DJ_MEMORY).map((t) => t.id));
    const { recommendations } = get();
    const pick = recommendations.find((r) => !recent.has(r.track_id)) ?? recommendations[0];
    if (!pick) return undefined;
    const track = trackFromRecommendation(pick);
    set({ queue: [...queue, track] });
    return track;
  };

  /** One request per song, shared by the lyrics view and the transition planner. */
  const requestLyrics = (trackId: number): Promise<LyricsResponse> => {
    let request = lyricsRequests.get(trackId);
    if (!request) {
      request = getTrackLyrics(trackId)
        .then((lyrics) => {
          // 'error' means the lyrics service was out of reach, so ask again later
          if (lyrics.fetch_status !== 'error') lyricsLookedUp.add(trackId);
          return lyrics;
        })
        .finally(() => lyricsRequests.delete(trackId));
      lyricsRequests.set(trackId, request);
    }
    return request;
  };

  /** Lyrics tell the server when a song is sung, so the mix can be planned around it. */
  const planAroundVocals = async () => {
    const { outgoing, incoming } = selectDecks(get());
    if (!get().vocalProtection || !outgoing.track || !incoming.track) return;
    const pair = [outgoing.track.id, incoming.track.id];
    const missing = pair.filter((id) => !lyricsLookedUp.has(id));
    if (missing.length === 0) return;

    await Promise.allSettled(missing.map(requestLyrics));
    const now = selectDecks(get());
    const samePair = now.outgoing.track?.id === pair[0] && now.incoming.track?.id === pair[1];
    if (samePair && !get().isCrossfading) await get().fetchTransitionPlan();
  };

  /** Keep the idle deck loaded with whatever plays next. */
  const stageNext = async () => {
    if (get().isCrossfading) return; // Staged again as soon as the mix ends
    const { queue, queueIndex, mode, currentTrack, activeDeckId } = get();
    const idleId = otherDeck(activeDeckId);
    let next: Track | undefined = queue[queueIndex + 1];
    if (!next) {
      // An old track left here would be mixed back in when the last song ends
      audioEngine.getDeck(idleId).unload();
      patchDeck(idleId, emptyDeck(idleId));
      set({ transitionPlan: null });
      if (mode !== 'ai-dj' || !currentTrack) return;
      next = await pickAiDjTrack();
      if (!next || get().isCrossfading || get().activeDeckId !== activeDeckId) return;
    }
    if (selectDecks(get()).incoming.track?.id !== next.id) await loadDeck(idleId, next);
    await get().fetchTransitionPlan();
    if (mode !== 'normal') void planAroundVocals();
  };

  /** Play a queue position from the start on the active deck. */
  const playAt = async (index: number) => {
    const track = get().queue[index];
    if (!track) return;
    const token = ++playToken;

    remember(track);
    set({
      currentTrack: track,
      queueIndex: index,
      isPlaying: true,
      isCrossfading: false,
      currentTime: 0,
      duration: track.duration ?? 0,
    });
    patchDeck(get().activeDeckId, {
      track,
      currentTime: 0,
      duration: track.duration ?? 0,
      playbackRate: 1.0,
    });
    const starting = audioEngine.loadAndPlay(track);
    void levelDeck(get().activeDeckId, track);
    const started = await starting;
    if (token !== playToken) return;
    if (!started) set({ isPlaying: false });

    void get().fetchCurrentTrackLyrics();
    void get().fetchRecommendations();
  };

  /** Make the incoming deck's track the current one, after a mix. */
  const adoptIncoming = () => {
    const activeDeckId = audioEngine.activeDeckId;
    const deck = audioEngine.getDeck(activeDeckId);
    const track = deck.currentTrack;
    if (!track) return;

    const { queue, queueIndex } = get();
    let nextIndex = queue.findIndex((t, i) => i > queueIndex && t.id === track.id);
    let nextQueue = queue;
    if (nextIndex === -1) {
      nextIndex = queueIndex + 1;
      nextQueue = [...queue.slice(0, nextIndex), track, ...queue.slice(nextIndex)];
    }

    remember(track);
    set({
      activeDeckId,
      currentTrack: nextQueue[nextIndex],
      queue: nextQueue,
      queueIndex: nextIndex,
      isPlaying: deck.isPlaying,
      isCrossfading: false,
      currentTime: deck.currentTime,
      duration: deck.duration || track.duration || 0,
      transitionPlan: null,
    });
    void get().fetchCurrentTrackLyrics();
    void get().fetchRecommendations();
    void stageNext();
  };

  /** Go straight to the next song, letting AI DJ find one if the queue is done. */
  const playNextOrStop = async () => {
    if (!get().queue[get().queueIndex + 1]) await stageNext();
    const { queue, queueIndex } = get();
    if (queue[queueIndex + 1]) {
      await playAt(queueIndex + 1);
      await stageNext();
    } else {
      stopAtEnd();
    }
  };

  const stopAtEnd = () => {
    audioEngine.pause();
    audioEngine.seek(0);
    set({ isPlaying: false, currentTime: 0 });
  };

  /** Change a preference and remember it. */
  const setPreference = (patch: Partial<Preferences>, replan = false) => {
    set(patch);
    savePreferences(get());
    if (replan) void get().fetchTransitionPlan();
  };

  /** Stop a preview, if there is one, without resuming what played before it. */
  const endPreview = () => {
    if (!get().isPreviewing) return;
    set({ isPreviewing: false });
    audioEngine.preview.stop();
  };

  // ── Audio engine events ────────────────────────────────────────────────────

  audioEngine.setOnTimeUpdate((time, duration, deckId) => {
    const state = get();
    const deck = deckId === 'A' ? state.deckA : state.deckB;
    patchDeck(deckId, { currentTime: time, duration: duration || deck.duration });
    if (deckId !== state.activeDeckId) return;
    set({ currentTime: time, duration: duration || state.duration });
    if (time > 0) consecutiveFailures = 0;

    // AutoMix: start blending near the natural end of the song
    const { incoming, outgoing } = selectDecks(state);
    if (state.mode === 'normal' || state.isCrossfading || !outgoing.isPlaying) return;
    if (!incoming.track || duration <= 10) return;
    // Assisted mode only mixes what the listener has agreed to
    if (state.mode === 'assisted' && state.approvedMix !== mixKey(state)) return;

    const plan = state.transitionPlan;
    const trigger = plan
      ? plan.outgoing_start_cue - (plan.beat_matched || plan.echo ? LOCK_SECONDS : 0)
      : Math.max(5, duration - state.transitionDuration - 0.5);
    if (time >= trigger) void state.startTransition();
  });

  audioEngine.setOnPlayStateChange((isPlaying, deckId) => {
    if (isPlaying) endPreview();
    patchDeck(deckId, { isPlaying });
    const { activeDeckId, isCrossfading } = get();
    if (deckId !== activeDeckId) return;
    // A song can end before the mix out of it does; the next one is playing by then
    if (!isPlaying && isCrossfading && audioEngine.incomingDeck.isPlaying) return;
    set({ isPlaying });
  });

  audioEngine.setOnCrossfadeChange((pos) => set({ crossfadePosition: pos }));

  audioEngine.setOnEnded((deckId) => {
    const { activeDeckId, isCrossfading } = get();
    // Mid-mix the incoming deck is already taking over
    if (deckId !== activeDeckId || isCrossfading) return;
    void playNextOrStop();
  });

  audioEngine.setOnError((deckId) => {
    const { activeDeckId, queue, queueIndex } = get();
    const deck = deckId === 'A' ? get().deckA : get().deckB;
    if (!deck.track) return;
    const failed = deck.track;
    notifyError(`Can't play "${failed.title}". The audio file is missing or damaged.`);

    if (deckId !== activeDeckId) {
      // Skip the broken upcoming track before it is needed
      if (get().isCrossfading) audioEngine.cancelTransition();
      set({ isCrossfading: false });
      patchDeck(deckId, emptyDeck(deckId));
      if (queue[queueIndex + 1]?.id === failed.id) get().removeFromQueue(queueIndex + 1);
      return;
    }
    consecutiveFailures++;
    if (queueIndex + 1 < queue.length && consecutiveFailures < MAX_CONSECUTIVE_FAILURES) {
      void playAt(queueIndex + 1).then(stageNext);
    } else {
      set({ isPlaying: false });
    }
  });

  const preferences = loadPreferences();
  audioEngine.setVolume(preferences.volume);
  audioEngine.crossfader.setCurve(preferences.crossfadeCurve);

  return {
    ...preferences,

    currentTrack: null,
    isPlaying: false,
    currentTime: 0,
    duration: 0,
    queue: [],
    queueIndex: -1,
    originalQueue: [],
    playbackHistory: [],

    activeDeckId: 'A',
    crossfadePosition: -1.0,
    isCrossfading: false,
    deckA: emptyDeck('A'),
    deckB: emptyDeck('B'),

    transitionPlan: null,
    isPlanning: false,
    recommendations: [],
    transitionHistory: [],
    isPreviewing: false,
    approvedMix: null,

    shuffleMode: 'off',
    shuffleSettings: loadShuffleSettings(),

    currentLyrics: null,
    loadingLyrics: false,
    lyricsTrackId: null,
    lyricsError: null,

    // ── Playback ─────────────────────────────────────────────────────────────

    play: async (track, songs) => {
      // Songs on a drive that is not connected would only be skipped one by one
      const queue = songs?.filter((t) => !t.missing || t.id === track?.id);
      const { shuffleMode, currentTrack } = get();
      if (!track && !queue?.length) {
        if (!currentTrack) return;
        set({ isPlaying: await audioEngine.play() });
        return;
      }

      if (queue?.length) {
        const start = Math.max(0, track ? queue.findIndex((t) => t.id === track.id) : 0);
        const rest = queue.filter((_, i) => i !== start);
        // With shuffle on, the chosen song leads and the rest follow it
        const ordered =
          shuffleMode === 'off'
            ? [...queue]
            : [queue[start], ...(shuffleMode === 'normal' ? fisherYatesShuffle(rest) : rest)];
        set({ originalQueue: [...queue], queue: ordered });
        await playAt(shuffleMode === 'off' ? start : 0);
        if (isSmart(shuffleMode)) await reorderUpcoming();
      } else if (track) {
        const existing = get().queue.findIndex((t) => t.id === track.id);
        if (existing === -1) {
          const at = get().queueIndex + 1;
          set((s) => ({
            queue: [...s.queue.slice(0, at), track, ...s.queue.slice(at)],
            originalQueue: [...s.originalQueue, track],
          }));
          await playAt(at);
        } else {
          await playAt(existing);
        }
      }
      await stageNext();
    },

    pause: () => {
      audioEngine.pause();
      set({ isPlaying: false });
    },

    togglePlay: async () => {
      const { isPlaying, currentTrack, pause, play } = get();
      if (isPlaying) {
        pause();
      } else if (currentTrack) {
        await play();
      } else {
        // Nothing chosen yet: start the library
        await play(undefined, useLibraryStore.getState().tracks);
      }
    },

    next: async () => {
      const { currentTrack, mode, isCrossfading, isPlaying, startTransition } = get();
      if (isCrossfading) {
        audioEngine.finishTransition();
        return;
      }
      if (mode !== 'normal' && isPlaying && selectDecks(get()).incoming.track) {
        await startTransition(SKIP_CROSSFADE_SECONDS);
        return;
      }
      if (currentTrack) await playNextOrStop();
    },

    prev: async () => {
      const { queueIndex, currentTime, seek } = get();
      if (currentTime > 3 || queueIndex <= 0) {
        seek(0);
        return;
      }
      await playAt(queueIndex - 1);
      await stageNext();
    },

    seek: (time) => {
      if (get().isCrossfading) {
        audioEngine.cancelTransition();
        set({ isCrossfading: false });
      }
      audioEngine.seek(time);
      set({ currentTime: time });
    },

    setVolume: (volume) => {
      audioEngine.setVolume(volume);
      setPreference({ volume });
    },

    setMode: (mode) => {
      setPreference({ mode });
      if (get().currentTrack) void stageNext();
    },

    // ── Queue ────────────────────────────────────────────────────────────────

    playQueueTrack: async (index) => {
      await playAt(index);
      await stageNext();
    },

    insertAsNextTrack: async (track) => {
      const { queue, queueIndex, currentTrack, originalQueue } = get();
      if (!currentTrack) {
        await get().primeDecks([track]);
        return;
      }
      if (track.id === currentTrack.id) return;
      const upcoming = queue.slice(queueIndex + 1).filter((t) => t.id !== track.id);
      set({
        queue: [...queue.slice(0, queueIndex + 1), track, ...upcoming],
        originalQueue: originalQueue.some((t) => t.id === track.id)
          ? originalQueue
          : [...originalQueue, track],
      });
      await stageNext();
    },

    removeFromQueue: (index) => {
      const { queue, queueIndex, originalQueue } = get();
      if (index === queueIndex || !queue[index]) return;
      const removed = queue[index];
      set({
        queue: queue.filter((_, i) => i !== index),
        queueIndex: index < queueIndex ? queueIndex - 1 : queueIndex,
        originalQueue: originalQueue.filter((t) => t.id !== removed.id),
      });
      if (index === queueIndex + 1) void stageNext();
    },

    forgetTrack: async (trackId) => {
      const without = (tracks: Track[]) => tracks.filter((t) => t.id !== trackId);
      const { queue, queueIndex, currentTrack, isPlaying } = get();
      const queueBefore = queue.slice(0, Math.max(0, queueIndex));
      const wasCurrent = currentTrack?.id === trackId;

      if (get().isCrossfading) {
        audioEngine.cancelTransition();
        set({ isCrossfading: false });
      }
      set((s) => ({
        queue: without(s.queue),
        // Points just before the deleted song when it was the current one
        queueIndex: queueIndex < 0 ? -1 : without(queueBefore).length - (wasCurrent ? 1 : 0),
        originalQueue: without(s.originalQueue),
        playbackHistory: without(s.playbackHistory),
        recommendations: s.recommendations.filter((r) => r.track_id !== trackId),
      }));

      if (wasCurrent) {
        const { activeDeckId, queue: left, queueIndex: at } = get();
        audioEngine.getDeck(activeDeckId).unload();
        patchDeck(activeDeckId, emptyDeck(activeDeckId));
        if (isPlaying && left[at + 1]) {
          await playAt(at + 1);
        } else {
          playToken++;
          set({ currentTrack: null, isPlaying: false, currentTime: 0, duration: 0, queue: [], queueIndex: -1 });
        }
      }
      await stageNext();
    },

    primeDecks: async (tracks) => {
      if (get().currentTrack || tracks.length === 0) return;
      const [first] = tracks;
      set({
        queue: [...tracks],
        originalQueue: [...tracks],
        queueIndex: 0,
        currentTrack: first,
        currentTime: 0,
        duration: first.duration ?? 0,
      });
      await loadDeck(get().activeDeckId, first);
      void get().fetchRecommendations();
      await stageNext();
    },

    // ── Dual-deck controls ───────────────────────────────────────────────────

    setCrossfadePosition: (pos) => {
      if (get().isCrossfading) return;
      audioEngine.setCrossfadePosition(pos);
      // Faded all the way to a deck that is playing: that deck now leads
      const { activeDeckId } = get();
      const farEnd = activeDeckId === 'A' ? pos >= 1 : pos <= -1;
      if (farEnd && audioEngine.incomingDeck.isPlaying) {
        audioEngine.handOver();
        adoptIncoming();
      }
    },

    setDeckEQ: (deckId, band, value) => {
      const { eq } = audioEngine.getDeck(deckId);
      if (band === 'low') eq.setLow(value);
      if (band === 'mid') eq.setMid(value);
      if (band === 'high') eq.setHigh(value);
      patchDeck(deckId, { eq: eq.getValues() });
    },

    resetDeckEQ: (deckId) => {
      audioEngine.getDeck(deckId).eq.reset();
      patchDeck(deckId, { eq: FLAT_EQ });
    },

    setDeckPlaybackRate: (deckId, rate) => {
      const deck = audioEngine.getDeck(deckId);
      deck.setPlaybackRate(rate);
      patchDeck(deckId, { playbackRate: deck.playbackRate });
    },

    setDeckVolume: (deckId, volume) => {
      audioEngine.getDeck(deckId).setVolume(volume);
      patchDeck(deckId, { volume });
    },

    seekDeck: (deckId, time) => {
      if (deckId === get().activeDeckId) {
        get().seek(time);
      } else if (!get().isCrossfading) {
        audioEngine.getDeck(deckId).seek(time);
        patchDeck(deckId, { currentTime: time });
      }
    },

    syncDeckBpm: (deckId, targetBpm) => {
      const deck = audioEngine.getDeck(deckId);
      deck.syncBpmTo(targetBpm);
      patchDeck(deckId, { playbackRate: deck.playbackRate });
    },

    loadTrackToDeck: async (deckId, track) => {
      const { activeDeckId, currentTrack, isPlaying, insertAsNextTrack, play } = get();
      // Decks mirror the queue, so loading one changes what plays now or next
      if (!currentTrack) {
        await get().primeDecks([track]);
      } else if (deckId !== activeDeckId) {
        await insertAsNextTrack(track);
      } else {
        await play(track);
        if (!isPlaying) get().pause();
      }
    },

    deckCue: (deckId) => audioEngine.getDeck(deckId).cue(),

    deckTogglePlay: async (deckId) => {
      if (deckId === get().activeDeckId) {
        await get().togglePlay();
        return;
      }
      const deck = audioEngine.getDeck(deckId);
      if (deck.isPlaying) deck.pause();
      else await deck.play();
    },

    // ── Intelligent transitions ──────────────────────────────────────────────

    startTransition: async (maxDuration) => {
      const { isCrossfading, transitionPlan: plan, transitionDuration } = get();
      const { outgoing, incoming } = selectDecks(get());
      if (isCrossfading || !outgoing.track || !incoming.track) return;

      const position = audioEngine.getCurrentTime();
      const remaining = audioEngine.getDuration() - position;
      const blend = fitBlend(plan, transitionDuration, position, remaining, maxDuration, loopPieceFor(plan));

      set({ isCrossfading: true });
      patchDeck('A', { eq: FLAT_EQ });
      patchDeck('B', { eq: FLAT_EQ });

      const completed = await audioEngine.transition(blend);
      if (!completed) {
        // Only reset if this mix is still the one on screen
        if (!audioEngine.isTransitioning) set({ isCrossfading: false });
        return;
      }

      // Without its bars, a loop is an ordinary beat-matched mix
      const planned = plan?.loop && !blend.loop ? 'bass_swap' : plan?.transition_type;
      const usedType = (blend.sync && planned) || 'soft_fade';
      lastMixType = usedType;
      adoptIncoming();
      if (plan) {
        try {
          await recordTransitionHistory({
            from_track_id: plan.from_track_id,
            to_track_id: plan.to_track_id,
            transition_score: plan.overall_score,
            transition_duration: Math.round(blend.duration * 10) / 10,
            transition_type: usedType,
          });
          await get().fetchTransitionHistory();
        } catch (err) {
          console.warn('Failed to record transition history:', err);
        }
      }
    },

    fetchTransitionPlan: async () => {
      const { bassManagement, vocalProtection, beatMatching, mixingStyle, transitionPlan } = get();
      const { autoDuration, transitionDuration } = get();
      const { outgoing, incoming } = selectDecks(get());
      const token = ++planToken;
      const from = outgoing.track?.id;
      const to = incoming.track?.id;
      if (!from || !to || from === to) {
        set({ transitionPlan: null, isPlanning: false });
        return;
      }

      const samePair = transitionPlan?.from_track_id === from && transitionPlan.to_track_id === to;
      set({ isPlanning: true, ...(samePair ? {} : { transitionPlan: null }) });
      try {
        const plan = await planTransition({
          from_track_id: from,
          to_track_id: to,
          style: mixingStyle,
          target_duration: autoDuration ? undefined : transitionDuration,
          beat_matching: beatMatching,
          last_type: lastMixType,
          bass_management: bassManagement,
          vocal_protection: vocalProtection,
        });
        if (token === planToken) {
          set({ transitionPlan: plan, isPlanning: false });
          void loadLoop(plan);
        }
      } catch (err) {
        console.error('Failed to compute transition plan:', err);
        if (token === planToken) set({ isPlanning: false });
      }
    },

    fetchRecommendations: async () => {
      const trackId = get().currentTrack?.id;
      if (!trackId) {
        set({ recommendations: [] });
        return;
      }
      // Several parts of the app ask at once when the song changes
      if (recommendationRequest?.trackId === trackId) return recommendationRequest.done;

      const request = {
        trackId,
        done: getTrackRecommendations(trackId, AI_DJ_MEMORY + 4)
          .then((recommendations) => {
            if (get().currentTrack?.id === trackId) set({ recommendations });
          })
          .catch((err) => console.error('Failed to load track recommendations:', err))
          .finally(() => {
            if (recommendationRequest === request) recommendationRequest = null;
          }),
      };
      recommendationRequest = request;
      return request.done;
    },

    fetchTransitionHistory: async () => {
      try {
        set({ transitionHistory: await getTransitionHistory(20) });
      } catch (err) {
        console.error('Failed to fetch transition history:', err);
      }
    },

    rateMix: async (historyId, rating) => {
      const update = (user_rating: number | null) =>
        set((s) => ({
          transitionHistory: s.transitionHistory.map((h) => (h.id === historyId ? { ...h, user_rating } : h)),
        }));
      const before = get().transitionHistory.find((h) => h.id === historyId)?.user_rating ?? null;
      update(rating);
      try {
        await rateTransition(historyId, rating);
      } catch (err) {
        console.error('Failed to save the rating:', err);
        update(before);
        notifyError('Your rating could not be saved.');
      }
    },

    togglePreview: async () => {
      if (get().isPreviewing) {
        endPreview();
        return;
      }
      const { transitionPlan: plan, isPlaying, isCrossfading, crossfadeCurve } = get();
      const { outgoing, incoming } = selectDecks(get());
      if (!plan || isCrossfading || !outgoing.track || !incoming.track) return;

      get().pause();
      set({ isPreviewing: true });
      const [from, to] = await Promise.all([getTrim(outgoing.track), getTrim(incoming.track)]);
      if (!get().isPreviewing) return;
      await audioEngine.preview.play({
        from: outgoing.track,
        to: incoming.track,
        plan,
        trims: { from, to },
        curve: crossfadeCurve,
        loopPiece: loopPieceFor(plan),
      });
      // Stopped by hand, or because something else started playing
      if (!get().isPreviewing) return;
      set({ isPreviewing: false });
      if (isPlaying) await get().play();
    },

    setMixApproved: (approved) => set({ approvedMix: approved ? mixKey(get()) : null }),

    chooseNext: async (track) => {
      await get().insertAsNextTrack(track);
      if (selectDecks(get()).incoming.track?.id === track.id) get().setMixApproved(true);
    },

    setBassManagement: (bassManagement) => setPreference({ bassManagement }, true),
    setVocalProtection: (vocalProtection) => setPreference({ vocalProtection }, true),
    setEvenLoudness: (evenLoudness) => {
      setPreference({ evenLoudness });
      const { deckA, deckB } = get();
      if (deckA.track) void levelDeck('A', deckA.track);
      if (deckB.track) void levelDeck('B', deckB.track);
    },
    setBeatMatching: (beatMatching) => setPreference({ beatMatching }, true),
    setTransitionDuration: (d) =>
      setPreference(d === 'auto' ? { autoDuration: true } : { autoDuration: false, transitionDuration: d }, true),
    setMixingStyle: (mixingStyle) => setPreference({ mixingStyle }, true),
    setCrossfadeCurve: (crossfadeCurve) => {
      audioEngine.crossfader.setCurve(crossfadeCurve);
      setPreference({ crossfadeCurve });
    },

    // ── Shuffle ──────────────────────────────────────────────────────────────

    setShuffleMode: async (shuffleMode) => {
      const { shuffleMode: previous, queue, queueIndex, currentTrack, originalQueue } = get();
      if (previous === shuffleMode) return;
      set({ shuffleMode });

      if (shuffleMode === 'off') {
        const position = originalQueue.findIndex((t) => t.id === currentTrack?.id);
        if (currentTrack && position === -1) {
          set({ queue: [currentTrack, ...originalQueue], queueIndex: 0 });
        } else {
          set({ queue: [...originalQueue], queueIndex: position });
        }
      } else if (shuffleMode === 'normal') {
        const played = queue.slice(0, queueIndex + 1);
        set({ queue: [...played, ...fisherYatesShuffle(queue.slice(queueIndex + 1))] });
      } else {
        setPreference({ mode: shuffleMode === 'ai-dj' ? 'ai-dj' : 'smart-mix' });
        if (currentTrack && queue.length <= 1) {
          // A single song has nothing to shuffle with, so draw on the library
          const others = useLibraryStore.getState().tracks.filter((t) => t.id !== currentTrack.id);
          const filled = [currentTrack, ...others];
          set({ queue: filled, originalQueue: filled, queueIndex: 0 });
        }
        await reorderUpcoming();
      }
      if (get().currentTrack) await stageNext();
    },

    toggleSmartShuffle: () => get().setShuffleMode(isSmart(get().shuffleMode) ? 'off' : 'smart'),

    reshuffleFromCurrent: async () => {
      await reorderUpcoming();
      await stageNext();
    },

    updateShuffleSettings: (updated) => {
      const shuffleSettings = { ...get().shuffleSettings, ...updated };
      set({ shuffleSettings });
      saveShuffleSettings(shuffleSettings);
    },

    // ── Lyrics ───────────────────────────────────────────────────────────────

    fetchCurrentTrackLyrics: async (forceRefresh = false) => {
      const { currentTrack, lyricsTrackId } = get();
      if (!currentTrack) return;
      const trackId = currentTrack.id;
      if (!forceRefresh && lyricsTrackId === trackId) return;

      const token = ++lyricsToken;
      set({
        lyricsTrackId: trackId,
        loadingLyrics: true,
        lyricsError: null,
        ...(lyricsTrackId === trackId ? {} : { currentLyrics: null }),
      });
      try {
        const lyrics = await (forceRefresh ? getTrackLyrics(trackId, true) : requestLyrics(trackId));
        if (token !== lyricsToken) return;
        const failed = lyrics.fetch_status === 'error';
        set({
          currentLyrics: failed ? null : lyrics,
          loadingLyrics: false,
          lyricsError: failed ? 'Lyrics currently unavailable' : null,
        });
      } catch (err) {
        if (token !== lyricsToken) return;
        console.warn('Failed to load lyrics for current track:', err);
        set({ loadingLyrics: false, lyricsError: 'Lyrics currently unavailable' });
      }
    },

    setCurrentLyrics: (lyrics) => {
      if (get().currentTrack?.id !== lyrics.track_id) return;
      lyricsToken++;
      set({
        currentLyrics: lyrics,
        lyricsTrackId: lyrics.track_id,
        loadingLyrics: false,
        lyricsError: null,
      });
    },
  };
});

/** The full library entry for a recommendation, or the best stand-in for it. */
export function trackFromRecommendation(rec: CompatibilityItem): Track {
  const track = useLibraryStore.getState().tracks.find((t) => t.id === rec.track_id) ?? {
    id: rec.track_id,
    title: rec.title,
    artist: rec.artist,
    format: '',
    bpm: rec.bpm,
    musicalKey: rec.camelot_key,
    energy: rec.energy,
  };
  return { ...track, smartShuffleScore: rec.overall_score, smartShuffleReason: rec.recommendation };
}

/** Songs after the current one that are analyzed before the rest of the library. */
const ANALYZED_AHEAD = 5;
const isWaiting = (status?: string | null) => status === 'pending' || status === 'processing';

// Keeps the analysis ahead of the music: what plays now, and what comes next
usePlayerStore.subscribe((state, before) => {
  if (state.queue === before.queue && state.queueIndex === before.queueIndex) return;
  const soon = state.queue.slice(Math.max(0, state.queueIndex), state.queueIndex + 1 + ANALYZED_AHEAD);
  const library = useLibraryStore.getState().tracks;
  // Songs in the queue may have been analyzed since they were put there
  const waiting = soon.filter((t) => isWaiting((library.find((l) => l.id === t.id) ?? t).analysisStatus));
  if (waiting.length === 0) return;
  analyzeFirst(waiting.map((t) => t.id)).catch((err: unknown) => {
    console.warn('The songs up next are analyzed in the usual order:', err);
  });
});

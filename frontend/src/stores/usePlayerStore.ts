import { create } from 'zustand';
import type {
  Track,
  PlayerMode,
  TransitionPlan,
  CompatibilityItem,
  TransitionHistoryItem,
  LyricsResponse,
  ShuffleMode,
  ShuffleSettings,
  SmartShuffleItem,
} from '../types';
import { audioEngine } from '../audio/AudioEngine';
import { useLibraryStore } from './useLibraryStore';
import { shuffleQueueManager } from '../audio/ShuffleQueue';
import {
  planTransition,
  getTrackRecommendations,
  recordTransitionHistory,
  getTransitionHistory,
  getSmartShuffleOrder,
  getTrackLyrics,
} from '../services/api';

export interface DeckState {
  id: 'A' | 'B';
  track: Track | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  playbackRate: number;
  eq: { low: number; mid: number; high: number };
}

interface PlayerState {
  // Master player state
  currentTrack: Track | null;
  isPlaying: boolean;
  volume: number;
  currentTime: number;
  duration: number;
  mode: PlayerMode;
  queue: Track[];
  queueIndex: number;

  // Dual-Deck State
  activeDeckId: 'A' | 'B';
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
  setCurrentTime: (t: number) => void;
  setDuration: (d: number) => void;
  setMode: (m: PlayerMode) => void;
  setQueue: (queue: Track[], startIndex?: number) => void;

  // Dual-Deck actions
  setCrossfadePosition: (pos: number) => void;
  autoCrossfade: (durationSeconds?: number) => Promise<void>;
  setDeckEQ: (deckId: 'A' | 'B', band: 'low' | 'mid' | 'high', value: number) => void;
  killBass: (deckId: 'A' | 'B') => void;
  resetDeckEQ: (deckId: 'A' | 'B') => void;
  setDeckPlaybackRate: (deckId: 'A' | 'B', rate: number) => void;
  syncDeckBpm: (deckId: 'A' | 'B', targetBpm: number) => void;
  loadTrackToDeck: (deckId: 'A' | 'B', track: Track) => Promise<void>;
  deckCue: (deckId: 'A' | 'B') => void;
  deckTogglePlay: (deckId: 'A' | 'B') => Promise<void>;

  // Phase 5 & 6: Intelligent Transitions & AI Mixing
  transitionPlan: TransitionPlan | null;
  isPlanning: boolean;
  recommendations: CompatibilityItem[];
  transitionHistory: TransitionHistoryItem[];
  bassManagement: boolean;
  vocalProtection: boolean;
  beatMatching: boolean;
  transitionDuration: number;
  isSmartShuffle: boolean;
  originalQueue: Track[];
  toggleSmartShuffle: () => Promise<void>;
  reshuffleFromCurrent: () => Promise<void>;
  removeFromQueue: (index: number) => void;
  playQueueTrack: (index: number) => Promise<void>;
  insertAsNextTrack: (track: Track) => Promise<void>;
  fetchTransitionPlan: (style?: 'smooth' | 'balanced' | 'energetic') => Promise<void>;
  executeSmartTransition: () => Promise<void>;
  fetchRecommendations: () => Promise<void>;
  fetchTransitionHistory: () => Promise<void>;
  setBassManagement: (v: boolean) => void;
  setVocalProtection: (v: boolean) => void;
  setBeatMatching: (v: boolean) => void;
  setTransitionDuration: (d: number) => void;
  clearTransitionPlan: () => void;

  // Shuffle Modes & Queue Optimization
  shuffleMode: ShuffleMode;
  shuffleSettings: ShuffleSettings;
  playbackHistory: Track[];
  nextSmartRecommendation: SmartShuffleItem | null;
  setShuffleMode: (mode: ShuffleMode) => Promise<void>;
  cycleShuffleMode: () => Promise<void>;
  updateShuffleSettings: (settings: Partial<ShuffleSettings>) => void;

  // Synced Lyrics
  currentLyrics: LyricsResponse | null;
  loadingLyrics: boolean;
  lyricsTrackId: number | null;
  lyricsError: string | null;
  fetchCurrentTrackLyrics: (forceRefresh?: boolean) => Promise<void>;
}

const DEFAULT_SHUFFLE_SETTINGS: ShuffleSettings = {
  max_bpm_diff: 15,
  max_tempo_adjustment_pct: 8,
  harmonic_preference: 'flexible',
  energy_preference: 'balanced',
  recent_exclusion_count: 5,
  transition_duration: 8,
  diversity_level: 'balanced',
};

function loadStoredShuffleSettings(): ShuffleSettings {
  try {
    const raw = localStorage.getItem('automix_shuffle_settings');
    if (raw) return { ...DEFAULT_SHUFFLE_SETTINGS, ...JSON.parse(raw) };
  } catch {}
  return DEFAULT_SHUFFLE_SETTINGS;
}

export const usePlayerStore = create<PlayerState>((set, get) => {
  // Synchronize AudioEngine events
  audioEngine.setOnTimeUpdate((time, duration, deckId) => {
    const active = get().activeDeckId;
    if (deckId === active) {
      set({
        currentTime: time,
        duration: duration || get().duration,
      });
    }

    if (deckId === 'A') {
      set((s) => ({ deckA: { ...s.deckA, currentTime: time, duration: duration || s.deckA.duration } }));
    } else {
      set((s) => ({ deckB: { ...s.deckB, currentTime: time, duration: duration || s.deckB.duration } }));
    }

    // Apple Music Style Automix trigger: if in smart-mix or ai-dj mode
    const { mode, queue, queueIndex, isCrossfading, isPlanning, transitionPlan } = get();
    if ((mode === 'smart-mix' || mode === 'ai-dj') && duration > 10 && !isCrossfading) {
      const incomingDeckId = active === 'A' ? 'B' : 'A';
      const incomingDeck = active === 'A' ? get().deckB : get().deckA;

      // Stage 1: Ensure upcoming track is staged on incoming deck and transition plan is prepared
      if (!incomingDeck.track && !isPlanning) {
        if (queueIndex + 1 < queue.length) {
          const nextTrack = queue[queueIndex + 1];
          void get().loadTrackToDeck(incomingDeckId, nextTrack).then(() => {
            void get().fetchTransitionPlan();
          });
        } else if (mode === 'ai-dj') {
          void get().fetchRecommendations().then(() => {
            const recs = get().recommendations;
            if (recs.length > 0) {
              const bestRec = recs[0];
              const recTrack: Track = {
                id: bestRec.track_id,
                title: bestRec.title,
                artist: bestRec.artist,
                format: 'mp3',
                bpm: bestRec.bpm,
                musicalKey: bestRec.camelot_key,
              };
              set((s) => ({ queue: [...s.queue, recTrack] }));
              void get().loadTrackToDeck(incomingDeckId, recTrack).then(() => {
                void get().fetchTransitionPlan();
              });
            }
          });
        }
      } else if (incomingDeck.track && !transitionPlan && !isPlanning) {
        // Upcoming track is loaded; compute transition plan ahead of time
        void get().fetchTransitionPlan();
      }

      // Stage 2: Dual-Song Automix Trigger
      // Apple Music triggers strictly at the song ending (natural outro / after lyrics finish)
      const { isCrossfading } = get();
      if (!isCrossfading && incomingDeck.track && duration > 0) {
        const planDuration = transitionPlan ? transitionPlan.duration : (get().transitionDuration || 8);
        const latestTrigger = Math.max(5, duration - planDuration - 0.5);
        let triggerTime = latestTrigger;
        if (transitionPlan && transitionPlan.outgoing_start_cue > 0) {
          // Strictly guard: Outro start cue must be within the ending outro window (final 22s)
          // and must NEVER exceed latestTrigger so the mix completes cleanly before track ends
          const earliestEnding = Math.max(5, duration - 22);
          triggerTime = Math.min(latestTrigger, Math.max(earliestEnding, transitionPlan.outgoing_start_cue));
        }

        if (time >= triggerTime) {
          if (transitionPlan) {
            void get().executeSmartTransition();
          } else if (!isPlanning) {
            void get().autoCrossfade(planDuration);
          }
        }
      }
    }
  });

  audioEngine.setOnPlayStateChange((isPlaying, deckId) => {
    const active = get().activeDeckId;
    if (deckId === active) {
      set({ isPlaying });
    }
    if (deckId === 'A') {
      set((s) => ({ deckA: { ...s.deckA, isPlaying } }));
    } else {
      set((s) => ({ deckB: { ...s.deckB, isPlaying } }));
    }
  });

  audioEngine.setOnCrossfadeChange((pos) => {
    set({ crossfadePosition: pos });
  });

  audioEngine.setOnEnded((deckId) => {
    const active = get().activeDeckId;
    if (deckId === active) {
      void get().next();
    }
  });

  return {
    currentTrack: null,
    isPlaying: false,
    volume: 0.75,
    currentTime: 0,
    duration: 0,
    mode: 'smart-mix',
    queue: [],
    queueIndex: -1,

    activeDeckId: 'A',
    crossfadePosition: -1.0,
    isCrossfading: false,
    deckA: {
      id: 'A',
      track: null,
      isPlaying: false,
      currentTime: 0,
      duration: 0,
      playbackRate: 1.0,
      eq: { low: 0, mid: 0, high: 0 },
    },
    deckB: {
      id: 'B',
      track: null,
      isPlaying: false,
      currentTime: 0,
      duration: 0,
      playbackRate: 1.0,
      eq: { low: 0, mid: 0, high: 0 },
    },

    // Phase 5 & 6: Intelligent Transitions State
    transitionPlan: null,
    isPlanning: false,
    recommendations: [],
    transitionHistory: [],
    bassManagement: true,
    vocalProtection: true,
    beatMatching: true,
    transitionDuration: 8,
    // Shuffle Modes & Queue Optimization
    shuffleMode: 'off',
    shuffleSettings: loadStoredShuffleSettings(),
    playbackHistory: [],
    nextSmartRecommendation: null,
    isSmartShuffle: false,
    originalQueue: [],

    // Synced lyrics state
    currentLyrics: null,
    loadingLyrics: false,
    lyricsTrackId: null,
    lyricsError: null,

    play: async (track?: Track, queue?: Track[]) => {
      const state = get();
      let targetTrack = track;
      let newQueue = queue ? [...queue] : [...state.queue];
      let newIndex = state.queueIndex;

      if (queue && queue.length > 0) {
        newQueue = [...queue];
        if (track) {
          const idx = newQueue.findIndex((t) => t.id === track.id);
          newIndex = idx !== -1 ? idx : 0;
          targetTrack = newQueue[newIndex];
        } else {
          newIndex = 0;
          targetTrack = newQueue[0];
        }
      } else if (track) {
        targetTrack = track;
        const idx = newQueue.findIndex((t) => t.id === track.id);
        if (idx !== -1) {
          newIndex = idx;
        } else {
          newQueue = [...newQueue, track];
          newIndex = newQueue.length - 1;
        }
      } else if (!targetTrack && state.currentTrack) {
        targetTrack = state.currentTrack;
      }

      if (!targetTrack) return;

      // Record to playback history
      shuffleQueueManager.pushHistory(targetTrack);
      set((s) => ({ playbackHistory: [...s.playbackHistory.slice(-49), targetTrack!] }));

      // Normal Shuffle reordering (Fisher-Yates)
      if (state.shuffleMode === 'normal' && targetTrack && newQueue.length > 1) {
        const fullPool = state.originalQueue.length > 0 ? state.originalQueue : newQueue;
        const played = newQueue.slice(0, newIndex);
        newQueue = shuffleQueueManager.createNormalShuffleQueue(fullPool, targetTrack, played);
        newIndex = newQueue.findIndex((t) => t.id === targetTrack.id);
        if (newIndex === -1) newIndex = 0;
      }

      // Smart Shuffle sequence optimization:
      // When Smart Shuffle is active, reorder all upcoming tracks in newQueue for optimal beat and harmonic matching
      if ((state.isSmartShuffle || state.shuffleMode === 'smart' || state.shuffleMode === 'ai-dj') && targetTrack) {
        const candidateTracks = (queue && queue.length > 0)
          ? newQueue.filter((t) => t.id !== targetTrack!.id)
          : newQueue.slice(newIndex + 1);

        if (candidateTracks.length > 0) {
          try {
            const candidateIds = candidateTracks.map((t) => t.id);
            const { shuffleSettings } = state;
            const resp = await getSmartShuffleOrder(targetTrack.id, candidateIds, {
              recent_track_ids: shuffleQueueManager.getRecentTrackIds(shuffleSettings.recent_exclusion_count),
              energy_preference: shuffleSettings.energy_preference,
              diversity_level: shuffleSettings.diversity_level,
              transition_duration: shuffleSettings.transition_duration,
            });
            const trackMap = new Map(candidateTracks.map((t) => [t.id, t]));
            const reorderedUpcoming: Track[] = [];

            for (const item of resp.ordered_tracks) {
              const t = trackMap.get(item.track_id);
              if (t) {
                reorderedUpcoming.push({
                  ...t,
                  bpm: item.bpm ?? t.bpm,
                  musicalKey: item.camelot_key ?? t.musicalKey,
                  smartShuffleScore: item.compatibility_score,
                  smartShuffleReason: item.reason,
                });
                trackMap.delete(item.track_id);
              }
            }
            for (const rem of trackMap.values()) {
              reorderedUpcoming.push(rem);
            }

            if (queue && queue.length > 0) {
              newQueue = [targetTrack, ...reorderedUpcoming];
              newIndex = 0;
            } else {
              const playedTracks = newQueue.slice(0, newIndex + 1);
              newQueue = [...playedTracks, ...reorderedUpcoming];
            }
            set({ nextSmartRecommendation: resp.ordered_tracks[0] || null });
          } catch (err) {
            console.warn('Smart shuffle reorder during play failed:', err);
          }
        }
      }

      const trackChanged = !state.currentTrack || state.currentTrack.id !== targetTrack.id;

      set({
        currentTrack: targetTrack,
        queue: newQueue,
        queueIndex: newIndex,
        isPlaying: true,
        ...(trackChanged ? { currentTime: 0, duration: targetTrack.duration ?? 0 } : {}),
      });

      // Update active deck state
      const activeId = get().activeDeckId;
      if (activeId === 'A') {
        set((s) => ({ deckA: { ...s.deckA, track: targetTrack } }));
      } else {
        set((s) => ({ deckB: { ...s.deckB, track: targetTrack } }));
      }

      if (trackChanged) {
        set({ currentLyrics: null, lyricsTrackId: null, lyricsError: null });
        await audioEngine.loadAndPlay(targetTrack);

        // Automatically fetch synchronized lyrics and match recommendations for active track
        void get().fetchCurrentTrackLyrics();
        void get().fetchRecommendations();

        // Preload upcoming track into incoming deck
        if (newIndex + 1 < newQueue.length) {
          const nextTrack = newQueue[newIndex + 1];
          await audioEngine.preloadUpcomingTrack(nextTrack);
          const incomingId = activeId === 'A' ? 'B' : 'A';
          if (incomingId === 'A') {
            set((s) => ({ deckA: { ...s.deckA, track: nextTrack } }));
          } else {
            set((s) => ({ deckB: { ...s.deckB, track: nextTrack } }));
          }
          // Compute transition plan immediately in background
          void get().fetchTransitionPlan();
        } else if (get().mode === 'ai-dj') {
          void get().fetchRecommendations().then(() => {
            const recs = get().recommendations;
            if (recs.length > 0) {
              const bestRec = recs[0];
              const recTrack: Track = {
                id: bestRec.track_id,
                title: bestRec.title,
                artist: bestRec.artist,
                format: 'mp3',
                bpm: bestRec.bpm,
                musicalKey: bestRec.camelot_key,
              };
              set((s) => ({ queue: [...s.queue, recTrack] }));
              void audioEngine.preloadUpcomingTrack(recTrack);
              const incomingId = activeId === 'A' ? 'B' : 'A';
              if (incomingId === 'A') {
                set((s) => ({ deckA: { ...s.deckA, track: recTrack } }));
              } else {
                set((s) => ({ deckB: { ...s.deckB, track: recTrack } }));
              }
              void get().fetchTransitionPlan();
            }
          });
        }
      } else {
        await audioEngine.play();
      }
    },

    pause: () => {
      audioEngine.pause();
      set({ isPlaying: false });
    },

    togglePlay: async () => {
      const { isPlaying, currentTrack, queue } = get();
      if (isPlaying) {
        audioEngine.pause();
        set({ isPlaying: false });
      } else if (currentTrack) {
        await audioEngine.play();
        set({ isPlaying: true });
      } else if (queue.length > 0) {
        await get().play(queue[0]);
      }
    },

    next: async () => {
      const { queue, queueIndex, mode, isCrossfading, transitionPlan, activeDeckId, deckA, deckB } = get();
      if (queue.length === 0) return;

      const incomingDeck = activeDeckId === 'A' ? deckB : deckA;

      // In Apple Music Automix mode, smoothly mix into the next track on the other deck
      if ((mode === 'smart-mix' || mode === 'ai-dj') && incomingDeck.track && !isCrossfading) {
        if (transitionPlan) {
          await get().executeSmartTransition();
          return;
        } else {
          await get().autoCrossfade(4);
          return;
        }
      }

      const nextIndex = queueIndex + 1;
      if (nextIndex < queue.length) {
        await get().play(queue[nextIndex]);
      } else {
        audioEngine.pause();
        audioEngine.seek(0);
        set({ isPlaying: false, currentTime: 0 });
      }
    },

    prev: async () => {
      const { queue, queueIndex, currentTime } = get();
      if (currentTime > 3) {
        audioEngine.seek(0);
        set({ currentTime: 0 });
        return;
      }

      if (queue.length === 0) return;
      const prevIndex = queueIndex - 1;
      if (prevIndex >= 0) {
        await get().play(queue[prevIndex]);
      } else {
        audioEngine.seek(0);
        set({ currentTime: 0 });
      }
    },

    seek: (time: number) => {
      audioEngine.seek(time);
      set({ currentTime: time });
    },

    setVolume: (v: number) => {
      audioEngine.setVolume(v);
      set({ volume: v });
    },

    setCurrentTime: (t: number) => set({ currentTime: t }),
    setDuration: (d: number) => set({ duration: d }),
    setMode: (m: PlayerMode) => set({ mode: m }),

    setQueue: (queue: Track[], startIndex = 0) => {
      set({
        queue,
        queueIndex: startIndex,
        currentTrack: queue[startIndex] || null,
      });
    },

    // ── Dual-Deck Controls ───────────────────────────────────────────────────

    setCrossfadePosition: (pos: number) => {
      audioEngine.setCrossfadePosition(pos);
      set({ crossfadePosition: pos });
    },

    autoCrossfade: async (durationSeconds = 8) => {
      if (get().isCrossfading) return;
      set({ isCrossfading: true });
      try {
        await audioEngine.transitionToIncoming(durationSeconds, () => {
          const newActiveId = audioEngine.activeDeckId;
          const newActiveDeck = newActiveId === 'A' ? get().deckA : get().deckB;
          const { queue, queueIndex } = get();
          const nextIndex = queueIndex + 1;

          set({
            activeDeckId: newActiveId,
            currentTrack: newActiveDeck.track,
            queueIndex: nextIndex,
            isPlaying: true,
            isCrossfading: false,
            crossfadePosition: newActiveId === 'A' ? -1.0 : 1.0,
            deckA: { ...get().deckA, playbackRate: 1.0 },
            deckB: { ...get().deckB, playbackRate: 1.0 },
          });

          // Preload next upcoming track into newly idle deck
          const idleId = newActiveId === 'A' ? 'B' : 'A';
          if (nextIndex + 1 < queue.length) {
            const upcoming = queue[nextIndex + 1];
            void audioEngine.preloadUpcomingTrack(upcoming);
            if (idleId === 'A') {
              set((s) => ({ deckA: { ...s.deckA, track: upcoming } }));
            } else {
              set((s) => ({ deckB: { ...s.deckB, track: upcoming } }));
            }
            void get().fetchTransitionPlan();
          } else if (get().mode === 'ai-dj') {
            void get().fetchRecommendations().then(() => {
              const recs = get().recommendations;
              if (recs.length > 0) {
                const bestRec = recs[0];
                const recTrack: Track = {
                  id: bestRec.track_id,
                  title: bestRec.title,
                  artist: bestRec.artist,
                  format: 'mp3',
                  bpm: bestRec.bpm,
                  musicalKey: bestRec.camelot_key,
                };
                set((s) => ({ queue: [...s.queue, recTrack] }));
                void audioEngine.preloadUpcomingTrack(recTrack);
                if (idleId === 'A') {
                  set((s) => ({ deckA: { ...s.deckA, track: recTrack } }));
                } else {
                  set((s) => ({ deckB: { ...s.deckB, track: recTrack } }));
                }
                void get().fetchTransitionPlan();
              }
            });
          }
        });
      } catch (err) {
        console.error('Auto crossfade failed:', err);
        set({ isCrossfading: false });
      }
    },

    setDeckEQ: (deckId: 'A' | 'B', band: 'low' | 'mid' | 'high', value: number) => {
      const deck = deckId === 'A' ? audioEngine.deckA : audioEngine.deckB;
      if (band === 'low') deck.eq.setLow(value);
      if (band === 'mid') deck.eq.setMid(value);
      if (band === 'high') deck.eq.setHigh(value);

      if (deckId === 'A') {
        set((s) => ({ deckA: { ...s.deckA, eq: { ...s.deckA.eq, [band]: value } } }));
      } else {
        set((s) => ({ deckB: { ...s.deckB, eq: { ...s.deckB.eq, [band]: value } } }));
      }
    },

    killBass: (deckId: 'A' | 'B') => {
      get().setDeckEQ(deckId, 'low', -40);
    },

    resetDeckEQ: (deckId: 'A' | 'B') => {
      const deck = deckId === 'A' ? audioEngine.deckA : audioEngine.deckB;
      deck.eq.reset();
      if (deckId === 'A') {
        set((s) => ({ deckA: { ...s.deckA, eq: { low: 0, mid: 0, high: 0 } } }));
      } else {
        set((s) => ({ deckB: { ...s.deckB, eq: { low: 0, mid: 0, high: 0 } } }));
      }
    },

    setDeckPlaybackRate: (deckId: 'A' | 'B', rate: number) => {
      const deck = deckId === 'A' ? audioEngine.deckA : audioEngine.deckB;
      deck.setPlaybackRate(rate);
      if (deckId === 'A') {
        set((s) => ({ deckA: { ...s.deckA, playbackRate: rate } }));
      } else {
        set((s) => ({ deckB: { ...s.deckB, playbackRate: rate } }));
      }
    },

    syncDeckBpm: (deckId: 'A' | 'B', targetBpm: number) => {
      const deck = deckId === 'A' ? audioEngine.deckA : audioEngine.deckB;
      deck.syncBpmTo(targetBpm);
      const newRate = deck.playbackRate;
      if (deckId === 'A') {
        set((s) => ({ deckA: { ...s.deckA, playbackRate: newRate } }));
      } else {
        set((s) => ({ deckB: { ...s.deckB, playbackRate: newRate } }));
      }
    },

    loadTrackToDeck: async (deckId: 'A' | 'B', track: Track) => {
      const deck = deckId === 'A' ? audioEngine.deckA : audioEngine.deckB;
      await deck.loadTrack(track);
      if (deckId === 'A') {
        set((s) => ({ deckA: { ...s.deckA, track } }));
      } else {
        set((s) => ({ deckB: { ...s.deckB, track } }));
      }
    },

    deckCue: (deckId: 'A' | 'B') => {
      const deck = deckId === 'A' ? audioEngine.deckA : audioEngine.deckB;
      deck.cue();
    },

    deckTogglePlay: async (deckId: 'A' | 'B') => {
      const deck = deckId === 'A' ? audioEngine.deckA : audioEngine.deckB;
      if (deck.isPlaying) {
        deck.pause();
      } else {
        await deck.play();
      }
    },

    // ── Phase 5 & 6 Transitions & AI Mixing ─────────────────────────────────

    fetchTransitionPlan: async (style = 'balanced') => {
      const { deckA, deckB, activeDeckId, bassManagement, vocalProtection, transitionDuration } = get();
      const outgoing = activeDeckId === 'A' ? deckA.track : deckB.track;
      const incoming = activeDeckId === 'A' ? deckB.track : deckA.track;

      if (!outgoing || !incoming || outgoing.id === incoming.id) {
        set({ transitionPlan: null });
        return;
      }

      set({ isPlanning: true });
      try {
        const plan = await planTransition({
          from_track_id: outgoing.id,
          to_track_id: incoming.id,
          style,
          target_duration: transitionDuration,
          bass_management: bassManagement,
          vocal_protection: vocalProtection,
        });
        set({ transitionPlan: plan, isPlanning: false });
      } catch (err) {
        console.error('Failed to compute transition plan:', err);
        set({ isPlanning: false });
      }
    },

    executeSmartTransition: async () => {
      const { transitionPlan, isCrossfading, beatMatching, mode } = get();
      if (!transitionPlan || isCrossfading) return;

      // In Apple Music Smart Mix mode, tempo pitch stretching is disabled (false)
      // so songs retain 100% original audio, natural pitch, and normal tempo.
      const enablePitchSync = mode === 'smart-mix' ? false : beatMatching;

      set({ isCrossfading: true });
      try {
        await audioEngine.executeSmartTransition(transitionPlan, enablePitchSync, () => {
          const newActive = audioEngine.activeDeckId;
          const nextTrack = newActive === 'A' ? get().deckA.track : get().deckB.track;
          const { queue, queueIndex } = get();
          const nextIndex = queueIndex + 1;

          set({
            activeDeckId: newActive,
            isCrossfading: false,
            currentTrack: nextTrack,
            queueIndex: nextIndex,
            transitionPlan: null,
            currentLyrics: null,
            lyricsTrackId: null,
            lyricsError: null,
            deckA: { ...get().deckA, playbackRate: 1.0 },
            deckB: { ...get().deckB, playbackRate: 1.0 },
          });

          // Refresh lyrics and match recommendations for newly active track
          void get().fetchCurrentTrackLyrics();
          void get().fetchRecommendations();

          // Preload upcoming track (e.g. Song 3) into the newly idle deck
          const idleId = newActive === 'A' ? 'B' : 'A';
          if (nextIndex + 1 < queue.length) {
            const upcoming = queue[nextIndex + 1];
            void audioEngine.preloadUpcomingTrack(upcoming);
            if (idleId === 'A') {
              set((s) => ({ deckA: { ...s.deckA, track: upcoming } }));
            } else {
              set((s) => ({ deckB: { ...s.deckB, track: upcoming } }));
            }
            void get().fetchTransitionPlan();
          } else if (get().mode === 'ai-dj') {
            void get().fetchRecommendations().then(() => {
              const recs = get().recommendations;
              if (recs.length > 0) {
                const bestRec = recs[0];
                const recTrack: Track = {
                  id: bestRec.track_id,
                  title: bestRec.title,
                  artist: bestRec.artist,
                  format: 'mp3',
                  bpm: bestRec.bpm,
                  musicalKey: bestRec.camelot_key,
                };
                set((s) => ({ queue: [...s.queue, recTrack] }));
                void audioEngine.preloadUpcomingTrack(recTrack);
                if (idleId === 'A') {
                  set((s) => ({ deckA: { ...s.deckA, track: recTrack } }));
                } else {
                  set((s) => ({ deckB: { ...s.deckB, track: recTrack } }));
                }
                void get().fetchTransitionPlan();
              }
            });
          }

          // Record transition history in background & refresh
          void recordTransitionHistory({
            from_track_id: transitionPlan.from_track_id,
            to_track_id: transitionPlan.to_track_id,
            transition_score: transitionPlan.overall_score,
            transition_duration: transitionPlan.duration,
            transition_type: transitionPlan.transition_type,
          })
            .then(() => {
              void get().fetchTransitionHistory();
            })
            .catch((historyErr) => {
              console.warn('Failed to record transition history:', historyErr);
            });
        });
      } catch (err) {
        console.error('Smart transition execution failed:', err);
        set({ isCrossfading: false });
      }
    },

    fetchRecommendations: async () => {
      const { activeDeckId, deckA, deckB, currentTrack } = get();
      const activeTrack = currentTrack || (activeDeckId === 'A' ? deckA.track : deckB.track);
      if (!activeTrack) {
        set({ recommendations: [] });
        return;
      }

      try {
        const recs = await getTrackRecommendations(activeTrack.id, 16);
        set({ recommendations: recs });
      } catch (err) {
        console.error('Failed to load track recommendations:', err);
      }
    },

    fetchTransitionHistory: async () => {
      try {
        const history = await getTransitionHistory(20);
        set({ transitionHistory: history });
      } catch (err) {
        console.error('Failed to fetch transition history:', err);
      }
    },

    insertAsNextTrack: async (track: Track) => {
      const { queue, queueIndex, activeDeckId } = get();
      const currentIdx = queueIndex >= 0 ? queueIndex : 0;
      // Filter out duplicate if this track is already in the upcoming queue
      const cleanQueue = queue.filter((t, i) => i <= currentIdx || t.id !== track.id);
      const newQueue = [
        ...cleanQueue.slice(0, currentIdx + 1),
        track,
        ...cleanQueue.slice(currentIdx + 1),
      ];
      set({ queue: newQueue });

      // Stage directly into the incoming idle deck
      const idleId = activeDeckId === 'A' ? 'B' : 'A';
      await audioEngine.preloadUpcomingTrack(track);
      if (idleId === 'A') {
        set((s) => ({ deckA: { ...s.deckA, track } }));
      } else {
        set((s) => ({ deckB: { ...s.deckB, track } }));
      }
      void get().fetchTransitionPlan();
    },

    fetchCurrentTrackLyrics: async (forceRefresh = false) => {
      const { currentTrack, loadingLyrics, lyricsTrackId } = get();
      if (!currentTrack) {
        set({ currentLyrics: null, loadingLyrics: false, lyricsTrackId: null, lyricsError: null });
        return;
      }

      // Prevent redundant simultaneous requests or re-fetching same track on render
      if (loadingLyrics && !forceRefresh) return;
      if (!forceRefresh && lyricsTrackId === currentTrack.id) return;

      set({ loadingLyrics: true, lyricsError: null });
      try {
        const lyrics = await getTrackLyrics(currentTrack.id, forceRefresh);
        set({
          currentLyrics: lyrics,
          loadingLyrics: false,
          lyricsTrackId: currentTrack.id,
          lyricsError: null,
        });
      } catch (err) {
        console.warn('Failed to load lyrics for current track:', err);
        set({
          loadingLyrics: false,
          lyricsTrackId: currentTrack.id,
          lyricsError: 'Lyrics currently unavailable',
        });
      }
    },

    setBassManagement: (v: boolean) => set({ bassManagement: v }),
    setVocalProtection: (v: boolean) => set({ vocalProtection: v }),
    setBeatMatching: (v: boolean) => set({ beatMatching: v }),
    setTransitionDuration: (d: number) => set({ transitionDuration: d }),

    setShuffleMode: async (mode: ShuffleMode) => {
      const state = get();
      if (state.shuffleMode === mode) return;

      const { queue, queueIndex, currentTrack, originalQueue, shuffleSettings } = state;

      if (mode === 'off') {
        const restored = originalQueue.length > 0 ? [...originalQueue] : [...queue];
        let newIdx = 0;
        if (currentTrack) {
          const found = restored.findIndex((t) => t.id === currentTrack.id);
          newIdx = found !== -1 ? found : 0;
        }
        set({
          shuffleMode: 'off',
          isSmartShuffle: false,
          queue: restored,
          queueIndex: newIdx,
          nextSmartRecommendation: null,
        });

        const activeDeck = get().activeDeckId;
        const idleId = activeDeck === 'A' ? 'B' : 'A';
        if (newIdx + 1 < restored.length) {
          const nextTrack = restored[newIdx + 1];
          await audioEngine.preloadUpcomingTrack(nextTrack);
          if (idleId === 'A') {
            set((s) => ({ deckA: { ...s.deckA, track: nextTrack } }));
          } else {
            set((s) => ({ deckB: { ...s.deckB, track: nextTrack } }));
          }
          void get().fetchTransitionPlan();
        }
        return;
      }

      if (mode === 'normal') {
        const fullPool = originalQueue.length > 0 ? originalQueue : queue;
        const currentIdx = queueIndex >= 0 ? queueIndex : 0;
        const played = queue.slice(0, currentIdx);

        const newQueue = shuffleQueueManager.createNormalShuffleQueue(fullPool, currentTrack, played);
        const newIdx = currentTrack ? newQueue.findIndex((t) => t.id === currentTrack.id) : 0;

        set({
          shuffleMode: 'normal',
          isSmartShuffle: false,
          originalQueue: originalQueue.length > 0 ? originalQueue : [...queue],
          queue: newQueue,
          queueIndex: newIdx !== -1 ? newIdx : 0,
          nextSmartRecommendation: null,
        });

        const activeDeck = get().activeDeckId;
        const idleId = activeDeck === 'A' ? 'B' : 'A';
        if (newIdx + 1 < newQueue.length) {
          const nextTrack = newQueue[newIdx + 1];
          await audioEngine.preloadUpcomingTrack(nextTrack);
          if (idleId === 'A') {
            set((s) => ({ deckA: { ...s.deckA, track: nextTrack } }));
          } else {
            set((s) => ({ deckB: { ...s.deckB, track: nextTrack } }));
          }
          void get().fetchTransitionPlan();
        }
        return;
      }

      if (mode === 'smart' || mode === 'ai-dj') {
        let currentQueue = queue;
        let currentIdx = queueIndex >= 0 ? queueIndex : 0;

        if (currentQueue.length <= 1) {
          const libTracks = useLibraryStore.getState().tracks;
          if (libTracks.length > 1) {
            currentQueue = currentTrack
              ? [currentTrack, ...libTracks.filter((t) => t.id !== currentTrack.id)]
              : [...libTracks];
            currentIdx = 0;
          }
        }

        const playedTracks = currentQueue.slice(0, currentIdx + 1);
        const remainingTracks = currentQueue.slice(currentIdx + 1);

        if (remainingTracks.length > 0) {
          try {
            const anchorId = currentTrack ? currentTrack.id : playedTracks[playedTracks.length - 1].id;
            const candidateIds = remainingTracks.map((t) => t.id);

            const resp = await getSmartShuffleOrder(anchorId, candidateIds, {
              recent_track_ids: shuffleQueueManager.getRecentTrackIds(shuffleSettings.recent_exclusion_count),
              energy_preference: shuffleSettings.energy_preference,
              diversity_level: shuffleSettings.diversity_level,
              transition_duration: shuffleSettings.transition_duration,
            });

            const trackMap = new Map(remainingTracks.map((t) => [t.id, t]));
            const reorderedUpcoming: Track[] = [];

            for (const item of resp.ordered_tracks) {
              const track = trackMap.get(item.track_id);
              if (track) {
                reorderedUpcoming.push({
                  ...track,
                  bpm: item.bpm ?? track.bpm,
                  musicalKey: item.camelot_key ?? track.musicalKey,
                  smartShuffleScore: item.compatibility_score,
                  smartShuffleReason: item.reason,
                });
                trackMap.delete(item.track_id);
              }
            }
            for (const rem of trackMap.values()) {
              reorderedUpcoming.push(rem);
            }

            const newQueue = [...playedTracks, ...reorderedUpcoming];
            set({
              shuffleMode: mode,
              isSmartShuffle: true,
              mode: mode === 'ai-dj' ? 'ai-dj' : 'smart-mix',
              originalQueue: originalQueue.length > 0 ? originalQueue : [...queue],
              queue: newQueue,
              queueIndex: currentIdx,
              nextSmartRecommendation: resp.ordered_tracks[0] || null,
            });

            const activeDeck = get().activeDeckId;
            const idleId = activeDeck === 'A' ? 'B' : 'A';
            if (currentIdx + 1 < newQueue.length) {
              const nextTrack = newQueue[currentIdx + 1];
              await audioEngine.preloadUpcomingTrack(nextTrack);
              if (idleId === 'A') {
                set((s) => ({ deckA: { ...s.deckA, track: nextTrack } }));
              } else {
                set((s) => ({ deckB: { ...s.deckB, track: nextTrack } }));
              }
              void get().fetchTransitionPlan();
            }
            return;
          } catch (err) {
            console.error('Smart shuffle optimization failed:', err);
          }
        }

        set({
          shuffleMode: mode,
          isSmartShuffle: true,
          mode: mode === 'ai-dj' ? 'ai-dj' : 'smart-mix',
        });
      }
    },

    cycleShuffleMode: async () => {
      const { shuffleMode } = get();
      const sequence: ShuffleMode[] = ['off', 'normal', 'smart', 'ai-dj'];
      const nextIdx = (sequence.indexOf(shuffleMode) + 1) % sequence.length;
      await get().setShuffleMode(sequence[nextIdx]);
    },

    updateShuffleSettings: (updated: Partial<ShuffleSettings>) => {
      const newSettings = { ...get().shuffleSettings, ...updated };
      set({ shuffleSettings: newSettings });
      try {
        localStorage.setItem('automix_shuffle_settings', JSON.stringify(newSettings));
      } catch {}
    },

    toggleSmartShuffle: async () => {
      const { shuffleMode } = get();
      if (shuffleMode === 'smart') {
        await get().setShuffleMode('off');
      } else {
        await get().setShuffleMode('smart');
      }
    },

    reshuffleFromCurrent: async () => {
      const { currentTrack, queue, queueIndex, activeDeckId } = get();
      if (!currentTrack || queue.length <= 1) return;

      const currentIdx = queueIndex >= 0 ? queueIndex : 0;
      const playedTracks = queue.slice(0, currentIdx + 1);
      const remainingTracks = queue.slice(currentIdx + 1);

      if (remainingTracks.length === 0) return;

      try {
        const candidateIds = remainingTracks.map((t) => t.id);
        const { shuffleSettings } = get();
        const resp = await getSmartShuffleOrder(currentTrack.id, candidateIds, {
          recent_track_ids: shuffleQueueManager.getRecentTrackIds(shuffleSettings.recent_exclusion_count),
          energy_preference: shuffleSettings.energy_preference,
          diversity_level: shuffleSettings.diversity_level,
          transition_duration: shuffleSettings.transition_duration,
        });
        const trackMap = new Map(remainingTracks.map((t) => [t.id, t]));
        const reorderedUpcoming: Track[] = [];

        for (const item of resp.ordered_tracks) {
          const track = trackMap.get(item.track_id);
          if (track) {
            reorderedUpcoming.push({
              ...track,
              bpm: item.bpm ?? track.bpm,
              musicalKey: item.camelot_key ?? track.musicalKey,
              smartShuffleScore: item.compatibility_score,
              smartShuffleReason: item.reason,
            });
            trackMap.delete(item.track_id);
          }
        }
        for (const remaining of trackMap.values()) {
          reorderedUpcoming.push(remaining);
        }

        const newQueue = [...playedTracks, ...reorderedUpcoming];
        set({
          queue: newQueue,
          isSmartShuffle: true,
          nextSmartRecommendation: resp.ordered_tracks[0] || null,
        });

        // Preload newly selected next track into idle deck
        const idleId = activeDeckId === 'A' ? 'B' : 'A';
        if (currentIdx + 1 < newQueue.length) {
          const nextTrack = newQueue[currentIdx + 1];
          await audioEngine.preloadUpcomingTrack(nextTrack);
          if (idleId === 'A') {
            set((s) => ({ deckA: { ...s.deckA, track: nextTrack } }));
          } else {
            set((s) => ({ deckB: { ...s.deckB, track: nextTrack } }));
          }
          void get().fetchTransitionPlan();
        }
      } catch (err) {
        console.error('reshuffleFromCurrent failed:', err);
      }
    },

    removeFromQueue: (index: number) => {
      const { queue, queueIndex, activeDeckId } = get();
      if (index < 0 || index >= queue.length) return;

      const newQueue = queue.filter((_, i) => i !== index);
      let newIndex = queueIndex;
      if (index < queueIndex) {
        newIndex--;
      }
      set({ queue: newQueue, queueIndex: newIndex });

      // If removed track was the upcoming staged track, re-stage the next track
      if (index === queueIndex + 1) {
        const idleId = activeDeckId === 'A' ? 'B' : 'A';
        if (queueIndex + 1 < newQueue.length) {
          const nextTrack = newQueue[queueIndex + 1];
          void audioEngine.preloadUpcomingTrack(nextTrack).then(() => {
            if (idleId === 'A') {
              set((s) => ({ deckA: { ...s.deckA, track: nextTrack } }));
            } else {
              set((s) => ({ deckB: { ...s.deckB, track: nextTrack } }));
            }
            void get().fetchTransitionPlan();
          });
        } else {
          if (idleId === 'A') {
            set((s) => ({ deckA: { ...s.deckA, track: null } }));
          } else {
            set((s) => ({ deckB: { ...s.deckB, track: null } }));
          }
          set({ transitionPlan: null });
        }
      }
    },

    playQueueTrack: async (index: number) => {
      const { queue } = get();
      if (index >= 0 && index < queue.length) {
        await get().play(queue[index]);
      }
    },

    clearTransitionPlan: () => {
      set({ transitionPlan: null });
    },
  };
});

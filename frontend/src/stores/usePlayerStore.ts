import { create } from 'zustand';
import type { Track, PlayerMode, TransitionPlan, CompatibilityItem } from '../types';
import { audioEngine } from '../audio/AudioEngine';
import { planTransition, getTrackRecommendations, recordTransitionHistory } from '../services/api';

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

  // Phase 5: Intelligent Transitions
  transitionPlan: TransitionPlan | null;
  isPlanning: boolean;
  recommendations: CompatibilityItem[];
  fetchTransitionPlan: (style?: 'smooth' | 'balanced' | 'energetic') => Promise<void>;
  executeSmartTransition: () => Promise<void>;
  fetchRecommendations: () => Promise<void>;
  clearTransitionPlan: () => void;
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

    // AutoMix trigger: if in smart-mix or ai-dj mode, auto-crossfade 12s before song ends
    const { mode, queue, queueIndex, isCrossfading } = get();
    if ((mode === 'smart-mix' || mode === 'ai-dj') && duration > 20 && !isCrossfading) {
      const remaining = duration - time;
      if (remaining <= 12 && remaining > 10 && queueIndex + 1 < queue.length) {
        void get().autoCrossfade(10);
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
    mode: 'normal',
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

    // Phase 5: Intelligent Transitions State
    transitionPlan: null,
    isPlanning: false,
    recommendations: [],

    play: async (track?: Track, queue?: Track[]) => {
      const state = get();
      let targetTrack = track;
      let newQueue = queue ?? state.queue;
      let newIndex = state.queueIndex;

      if (queue && queue.length > 0) {
        newQueue = queue;
        if (track) {
          const idx = queue.findIndex((t) => t.id === track.id);
          newIndex = idx !== -1 ? idx : 0;
          targetTrack = queue[newIndex];
        } else {
          newIndex = 0;
          targetTrack = queue[0];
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
        await audioEngine.loadAndPlay(targetTrack);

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
      const { queue, queueIndex } = get();
      if (queue.length === 0) return;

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
      set({ isCrossfading: true });
      await audioEngine.transitionToIncoming(durationSeconds, () => {
        const newActiveId = audioEngine.activeDeckId;
        const newActiveDeck = newActiveId === 'A' ? get().deckA : get().deckB;
        set({
          activeDeckId: newActiveId,
          currentTrack: newActiveDeck.track,
          isPlaying: true,
          isCrossfading: false,
          crossfadePosition: newActiveId === 'A' ? -1.0 : 1.0,
        });

        // Preload next upcoming track into newly idle deck
        const { queue, queueIndex } = get();
        const nextIndex = queueIndex + 1;
        if (nextIndex + 1 < queue.length) {
          const upcoming = queue[nextIndex + 1];
          void audioEngine.preloadUpcomingTrack(upcoming);
          const idleId = newActiveId === 'A' ? 'B' : 'A';
          if (idleId === 'A') {
            set((s) => ({ deckA: { ...s.deckA, track: upcoming } }));
          } else {
            set((s) => ({ deckB: { ...s.deckB, track: upcoming } }));
          }
        }
      });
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

    // ── Phase 5 Transitions ──────────────────────────────────────────────────

    fetchTransitionPlan: async (style = 'balanced') => {
      const { deckA, deckB, activeDeckId } = get();
      const outgoing = activeDeckId === 'A' ? deckA.track : deckB.track;
      const incoming = activeDeckId === 'A' ? deckB.track : deckA.track;

      if (!outgoing || !incoming) {
        set({ transitionPlan: null });
        return;
      }

      set({ isPlanning: true });
      try {
        const plan = await planTransition({
          from_track_id: outgoing.id,
          to_track_id: incoming.id,
          style,
          bass_management: true,
          vocal_protection: true,
        });
        set({ transitionPlan: plan, isPlanning: false });
      } catch (err) {
        console.error('Failed to compute transition plan:', err);
        set({ isPlanning: false });
      }
    },

    executeSmartTransition: async () => {
      const { transitionPlan, isCrossfading } = get();
      if (!transitionPlan || isCrossfading) return;

      set({ isCrossfading: true });
      try {
        await audioEngine.executeSmartTransition(transitionPlan, () => {
          const newActive = audioEngine.activeDeckId;
          const nextTrack = newActive === 'A' ? get().deckA.track : get().deckB.track;

          set({
            activeDeckId: newActive,
            isCrossfading: false,
            currentTrack: nextTrack,
            transitionPlan: null,
          });

          // Record transition history in background
          void recordTransitionHistory({
            from_track_id: transitionPlan.from_track_id,
            to_track_id: transitionPlan.to_track_id,
            transition_score: transitionPlan.overall_score,
            transition_duration: transitionPlan.duration,
            transition_type: transitionPlan.transition_type,
          });
        });
      } catch (err) {
        console.error('Smart transition execution failed:', err);
        set({ isCrossfading: false });
      }
    },

    fetchRecommendations: async () => {
      const { activeDeckId, deckA, deckB } = get();
      const activeTrack = activeDeckId === 'A' ? deckA.track : deckB.track;
      if (!activeTrack) {
        set({ recommendations: [] });
        return;
      }

      try {
        const recs = await getTrackRecommendations(activeTrack.id, 6);
        set({ recommendations: recs });
      } catch (err) {
        console.error('Failed to load track recommendations:', err);
      }
    },

    clearTransitionPlan: () => {
      set({ transitionPlan: null });
    },
  };
});

import { create } from 'zustand';
import type { Track, PlayerMode } from '../types';

interface PlayerState {
  currentTrack: Track | null;
  isPlaying: boolean;
  volume: number;
  currentTime: number;
  duration: number;
  mode: PlayerMode;
  play: (track?: Track) => void;
  pause: () => void;
  togglePlay: () => void;
  next: () => void;
  prev: () => void;
  seek: (time: number) => void;
  setVolume: (v: number) => void;
  setCurrentTime: (t: number) => void;
  setDuration: (d: number) => void;
  setMode: (m: PlayerMode) => void;
}

export const usePlayerStore = create<PlayerState>((set) => ({
  currentTrack: null,
  isPlaying: false,
  volume: 0.75,
  currentTime: 0,
  duration: 0,
  mode: 'normal',

  play: (track?: Track) =>
    set({
      isPlaying: true,
      ...(track ? { currentTrack: track, currentTime: 0, duration: track.duration ?? 0 } : {}),
    }),

  pause: () => set({ isPlaying: false }),

  togglePlay: () => set((s) => ({ isPlaying: !s.isPlaying })),

  next: () => {
    // Phase 2 — playlist-aware next
  },

  prev: () => {
    // Phase 2 — playlist-aware prev
  },

  seek: (time: number) => set({ currentTime: time }),
  setVolume: (v: number) => set({ volume: v }),
  setCurrentTime: (t: number) => set({ currentTime: t }),
  setDuration: (d: number) => set({ duration: d }),
  setMode: (m: PlayerMode) => set({ mode: m }),
}));

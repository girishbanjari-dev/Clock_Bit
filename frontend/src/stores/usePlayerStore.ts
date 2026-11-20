import { create } from 'zustand';
import type { Track, PlayerMode } from '../types';
import { audioEngine } from '../audio/AudioEngine';

interface PlayerState {
  currentTrack: Track | null;
  isPlaying: boolean;
  volume: number;
  currentTime: number;
  duration: number;
  mode: PlayerMode;
  queue: Track[];
  queueIndex: number;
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
}

export const usePlayerStore = create<PlayerState>((set, get) => {
  // Sync AudioEngine events to store
  audioEngine.setOnTimeUpdate((time, duration) => {
    set({
      currentTime: time,
      duration: duration || get().duration,
    });
  });

  audioEngine.setOnPlayStateChange((isPlaying) => {
    set({ isPlaying });
  });

  audioEngine.setOnEnded(() => {
    // When track ends, advance to next track in queue
    void get().next();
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

      if (trackChanged) {
        await audioEngine.loadAndPlay(targetTrack);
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
        // End of queue: stop playback and reset position
        audioEngine.pause();
        audioEngine.seek(0);
        set({ isPlaying: false, currentTime: 0 });
      }
    },

    prev: async () => {
      const { queue, queueIndex, currentTime } = get();
      // If played more than 3 seconds, restart current track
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
  };
});

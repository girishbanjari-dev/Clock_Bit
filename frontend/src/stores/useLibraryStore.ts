import { create } from 'zustand';
import type { Track } from '../types';
import * as api from '../services/api';

interface LibraryState {
  tracks: Track[];
  loading: boolean;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  fetchTracks: () => Promise<void>;
  importTrack: (file: File) => Promise<void>;
  deleteTrack: (id: number) => Promise<void>;
}

export const useLibraryStore = create<LibraryState>((set, get) => ({
  tracks: [],
  loading: false,
  searchQuery: '',

  setSearchQuery: (q: string) => set({ searchQuery: q }),

  fetchTracks: async () => {
    set({ loading: true });
    try {
      const tracks = await api.getTracks(get().searchQuery || undefined);
      set({ tracks, loading: false });
    } catch {
      set({ loading: false });
    }
  },

  importTrack: async (file: File) => {
    set({ loading: true });
    try {
      await api.importTrack(file);
      await get().fetchTracks();
    } catch {
      set({ loading: false });
    }
  },

  deleteTrack: async (id: number) => {
    try {
      await api.deleteTrack(id);
      set((s) => ({ tracks: s.tracks.filter((t) => t.id !== id) }));
    } catch {
      /* swallow */
    }
  },
}));

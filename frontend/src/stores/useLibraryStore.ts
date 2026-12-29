import { create } from 'zustand';
import type { Track } from '../types';
import * as api from '../services/api';

interface LibraryState {
  /** The whole library; views filter it with `searchQuery`. */
  tracks: Track[];
  loading: boolean;
  error: string | null;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  fetchTracks: () => Promise<void>;
  /** Rejects when the import fails, so the caller can say why. */
  importTrack: (file: File) => Promise<Track>;
  deleteTrack: (id: number) => Promise<void>;
}

let fetchToken = 0;

export const useLibraryStore = create<LibraryState>((set) => ({
  tracks: [],
  loading: false,
  error: null,
  searchQuery: '',

  setSearchQuery: (searchQuery) => set({ searchQuery }),

  fetchTracks: async () => {
    const token = ++fetchToken;
    set({ loading: true });
    try {
      const tracks = await api.getTracks();
      if (token === fetchToken) set({ tracks, loading: false, error: null });
    } catch (err) {
      if (token === fetchToken) set({ loading: false, error: api.errorMessage(err) });
    }
  },

  importTrack: async (file) => {
    const track = await api.importTrack(file);
    set((s) => ({ tracks: [track, ...s.tracks] }));
    return track;
  },

  deleteTrack: async (id) => {
    await api.deleteTrack(id);
    set((s) => ({ tracks: s.tracks.filter((t) => t.id !== id) }));
  },
}));

/** Case-insensitive match on title, artist and album. */
export function searchTracks(tracks: Track[], query: string): Track[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return tracks;
  return tracks.filter((t) => {
    const text = `${t.title} ${t.artist ?? ''} ${t.album ?? ''}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });
}

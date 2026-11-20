import { create } from 'zustand';
import type { Playlist, CreatePlaylistPayload } from '../types';
import * as api from '../services/api';

interface PlaylistState {
  playlists: Playlist[];
  loading: boolean;
  fetchPlaylists: () => Promise<void>;
  createPlaylist: (data: CreatePlaylistPayload) => Promise<void>;
  deletePlaylist: (id: number) => Promise<void>;
  addTrack: (playlistId: number, trackId: number) => Promise<void>;
  removeTrack: (playlistId: number, trackId: number) => Promise<void>;
}

export const usePlaylistStore = create<PlaylistState>((set, get) => ({
  playlists: [],
  loading: false,

  fetchPlaylists: async () => {
    set({ loading: true });
    try {
      const playlists = await api.getPlaylists();
      set({ playlists, loading: false });
    } catch {
      set({ loading: false });
    }
  },

  createPlaylist: async (data: CreatePlaylistPayload) => {
    try {
      await api.createPlaylist(data);
      await get().fetchPlaylists();
    } catch {
      /* swallow */
    }
  },

  deletePlaylist: async (id: number) => {
    try {
      await api.deletePlaylist(id);
      set((s) => ({ playlists: s.playlists.filter((p) => p.id !== id) }));
    } catch {
      /* swallow */
    }
  },

  addTrack: async (playlistId: number, trackId: number) => {
    try {
      await api.addTrackToPlaylist(playlistId, trackId);
      await get().fetchPlaylists();
    } catch {
      /* swallow */
    }
  },

  removeTrack: async (playlistId: number, trackId: number) => {
    try {
      await api.removeTrackFromPlaylist(playlistId, trackId);
      await get().fetchPlaylists();
    } catch {
      /* swallow */
    }
  },
}));

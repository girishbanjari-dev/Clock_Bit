import { create } from 'zustand';
import type { Playlist, CreatePlaylistPayload } from '../types';
import * as api from '../services/api';

interface PlaylistState {
  playlists: Playlist[];
  loading: boolean;
  fetchPlaylists: () => Promise<void>;
  // The actions below reject on failure, so the caller can say why
  createPlaylist: (data: CreatePlaylistPayload) => Promise<Playlist>;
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
      set({ playlists: await api.getPlaylists() });
    } catch (err) {
      console.error('Failed to load playlists:', err);
    } finally {
      set({ loading: false });
    }
  },

  createPlaylist: async (data) => {
    const playlist = await api.createPlaylist(data);
    await get().fetchPlaylists();
    return playlist;
  },

  deletePlaylist: async (id) => {
    await api.deletePlaylist(id);
    set((s) => ({ playlists: s.playlists.filter((p) => p.id !== id) }));
  },

  addTrack: async (playlistId, trackId) => {
    await api.addTrackToPlaylist(playlistId, trackId);
    await get().fetchPlaylists();
  },

  removeTrack: async (playlistId, trackId) => {
    await api.removeTrackFromPlaylist(playlistId, trackId);
    await get().fetchPlaylists();
  },
}));

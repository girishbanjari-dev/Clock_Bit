import { create } from 'zustand';
import type { ActiveView, Notification } from '../types';

interface UIState {
  activeView: ActiveView;
  sidebarOpen: boolean;
  queueOpen: boolean;
  lyricsOpen: boolean;
  notifications: Notification[];
  /** The playlist shown on the playlists page, or null for all of them. */
  playlistId: number | null;
  setActiveView: (view: ActiveView) => void;
  openPlaylist: (id: number) => void;
  toggleSidebar: () => void;
  toggleQueue: () => void;
  setQueueOpen: (v: boolean) => void;
  toggleLyrics: () => void;
  setLyricsOpen: (v: boolean) => void;
  addNotification: (n: Omit<Notification, 'id' | 'createdAt'>) => void;
  removeNotification: (id: string) => void;
}

let notifCounter = 0;

export const useUIStore = create<UIState>((set) => ({
  activeView: 'dashboard',
  sidebarOpen: true,
  queueOpen: false,
  lyricsOpen: false,
  notifications: [],
  playlistId: null,

  setActiveView: (view: ActiveView) => set({ activeView: view, playlistId: null }),
  openPlaylist: (playlistId) => set({ activeView: 'playlists', playlistId }),
  toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
  toggleQueue: () => set((s) => ({ queueOpen: !s.queueOpen })),
  setQueueOpen: (v: boolean) => set({ queueOpen: v }),
  toggleLyrics: () => set((s) => ({ lyricsOpen: !s.lyricsOpen })),
  setLyricsOpen: (v: boolean) => set({ lyricsOpen: v }),

  addNotification: (n) => {
    const id = `notif-${++notifCounter}`;
    const notification: Notification = { ...n, id, createdAt: Date.now() };
    set((s) => ({ notifications: [...s.notifications, notification] }));
    setTimeout(() => {
      set((s) => ({ notifications: s.notifications.filter((x) => x.id !== id) }));
    }, 5000);
  },

  removeNotification: (id: string) =>
    set((s) => ({ notifications: s.notifications.filter((x) => x.id !== id) })),
}));

import { create } from 'zustand';
import type { ActiveView, Notification } from '../types';

interface UIState {
  activeView: ActiveView;
  sidebarOpen: boolean;
  queueOpen: boolean;
  lyricsOpen: boolean;
  notifications: Notification[];
  setActiveView: (view: ActiveView) => void;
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

  setActiveView: (view: ActiveView) => set({ activeView: view }),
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

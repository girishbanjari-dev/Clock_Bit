import { create } from 'zustand';
import type { ActiveView, Notification } from '../types';

interface UIState {
  activeView: ActiveView;
  sidebarOpen: boolean;
  notifications: Notification[];
  setActiveView: (view: ActiveView) => void;
  toggleSidebar: () => void;
  addNotification: (n: Omit<Notification, 'id' | 'createdAt'>) => void;
  removeNotification: (id: string) => void;
}

let notifCounter = 0;

export const useUIStore = create<UIState>((set) => ({
  activeView: 'dashboard',
  sidebarOpen: true,
  notifications: [],

  setActiveView: (view: ActiveView) => set({ activeView: view }),
  toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),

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

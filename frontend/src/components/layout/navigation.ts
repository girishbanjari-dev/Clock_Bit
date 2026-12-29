import { Disc3, LayoutDashboard, Library, ListMusic, Settings } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { ActiveView } from '../../types';

export const NAV_ITEMS: { view: ActiveView; icon: LucideIcon; label: string }[] = [
  { view: 'dashboard', icon: LayoutDashboard, label: 'Home' },
  { view: 'library', icon: Library, label: 'Library' },
  { view: 'playlists', icon: ListMusic, label: 'Playlists' },
  { view: 'automix', icon: Disc3, label: 'DJ Studio' },
  { view: 'settings', icon: Settings, label: 'Settings' },
];

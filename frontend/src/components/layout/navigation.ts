import { Disc3, House, ListMusic, Music2, Settings } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { ActiveView } from '../../types';

export const NAV_ITEMS: { view: ActiveView; icon: LucideIcon; label: string }[] = [
  { view: 'dashboard', icon: House, label: 'Home' },
  { view: 'library', icon: Music2, label: 'Songs' },
  { view: 'playlists', icon: ListMusic, label: 'Playlists' },
  { view: 'automix', icon: Disc3, label: 'DJ Studio' },
  { view: 'settings', icon: Settings, label: 'Settings' },
];

import { useState } from 'react';
import { PlaylistView } from '../components/playlist/PlaylistView';
import { PlaylistDetail } from '../components/playlist/PlaylistDetail';
import type { Playlist } from '../types';
import * as api from '../services/api';

export function PlaylistsPage() {
  const [selected, setSelected] = useState<Playlist | null>(null);

  const handleSelect = async (p: Playlist) => {
    try {
      const full = await api.getPlaylist(p.id);
      setSelected(full);
    } catch {
      setSelected(p);
    }
  };

  if (selected) {
    return <PlaylistDetail playlist={selected} onBack={() => setSelected(null)} />;
  }

  return <PlaylistView onSelect={handleSelect} />;
}

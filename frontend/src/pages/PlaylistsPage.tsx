import { useState } from 'react';
import { PlaylistDetail } from '../components/playlist/PlaylistDetail';
import { PlaylistView } from '../components/playlist/PlaylistView';

export function PlaylistsPage() {
  const [selectedId, setSelectedId] = useState<number | null>(null);

  return selectedId === null ? (
    <PlaylistView onSelect={(playlist) => setSelectedId(playlist.id)} />
  ) : (
    <PlaylistDetail playlistId={selectedId} onBack={() => setSelectedId(null)} />
  );
}

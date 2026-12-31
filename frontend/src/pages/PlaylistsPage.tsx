import { PlaylistDetail } from '../components/playlist/PlaylistDetail';
import { PlaylistView } from '../components/playlist/PlaylistView';
import { useUIStore } from '../stores/useUIStore';

export function PlaylistsPage() {
  const playlistId = useUIStore((s) => s.playlistId);
  const { openPlaylist, setActiveView } = useUIStore.getState();

  return playlistId === null ? (
    <PlaylistView onSelect={(playlist) => openPlaylist(playlist.id)} />
  ) : (
    <PlaylistDetail key={playlistId} playlistId={playlistId} onBack={() => setActiveView('playlists')} />
  );
}

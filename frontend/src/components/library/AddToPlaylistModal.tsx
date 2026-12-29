import { useEffect, useState } from 'react';
import { ListMusic } from 'lucide-react';
import { errorMessage } from '../../services/api';
import { usePlaylistStore } from '../../stores/usePlaylistStore';
import { useUIStore } from '../../stores/useUIStore';
import type { Playlist, Track } from '../../types';
import { plural } from '../../utils/format';
import { Button } from '../common/Button';
import { Modal } from '../common/Modal';
import { TEXT_INPUT } from '../common/styles';

interface AddToPlaylistModalProps {
  track: Track;
  onClose: () => void;
}

export function AddToPlaylistModal({ track, onClose }: AddToPlaylistModalProps) {
  const { playlists, fetchPlaylists, addTrack, createPlaylist } = usePlaylistStore();
  const addNotification = useUIStore((s) => s.addNotification);
  const [newName, setNewName] = useState('');

  useEffect(() => {
    void fetchPlaylists();
  }, [fetchPlaylists]);

  const add = async (playlist: Pick<Playlist, 'id' | 'name'>) => {
    try {
      await addTrack(playlist.id, track.id);
      addNotification({ type: 'success', message: `Added "${track.title}" to "${playlist.name}".` });
      onClose();
    } catch (err) {
      addNotification({ type: 'error', message: errorMessage(err) });
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = newName.trim();
    if (!name) return;
    try {
      await add(await createPlaylist({ name, description: '' }));
    } catch (err) {
      addNotification({ type: 'error', message: errorMessage(err) });
    }
  };

  return (
    <Modal open onClose={onClose} title="Add to playlist">
      <p className="mb-4 text-sm text-zinc-400 truncate">{track.title}</p>
      {playlists.length > 0 && (
        <ul className="mb-4 -mx-2 max-h-60 overflow-y-auto">
          {playlists.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => void add(p)}
                className="w-full flex items-center gap-3 px-2 py-2.5 rounded-lg text-left text-sm hover:bg-white/[0.07]"
              >
                <ListMusic size={16} className="text-zinc-500 shrink-0" />
                <span className="flex-1 truncate">{p.name}</span>
                <span className="text-xs text-zinc-500">{plural(p.track_count, 'song')}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={(e) => void handleCreate(e)} className="flex gap-2">
        <input
          aria-label="New playlist name"
          placeholder="New playlist name"
          value={newName}
          maxLength={500}
          onChange={(e) => setNewName(e.target.value)}
          className={TEXT_INPUT}
        />
        <Button type="submit" disabled={!newName.trim()}>
          Create
        </Button>
      </form>
    </Modal>
  );
}

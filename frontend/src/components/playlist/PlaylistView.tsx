import { useEffect, useState } from 'react';
import { ListMusic, Plus } from 'lucide-react';
import { errorMessage } from '../../services/api';
import { usePlaylistStore } from '../../stores/usePlaylistStore';
import { useUIStore } from '../../stores/useUIStore';
import type { Playlist } from '../../types';
import { plural } from '../../utils/format';
import { Button } from '../common/Button';
import { EmptyState } from '../common/EmptyState';
import { LoadingSpinner } from '../common/LoadingSpinner';
import { Modal } from '../common/Modal';
import { TEXT_INPUT } from '../common/styles';
import { TrackArt } from '../common/TrackArt';

interface PlaylistViewProps {
  onSelect: (playlist: Playlist) => void;
}

export function PlaylistView({ onSelect }: PlaylistViewProps) {
  const { playlists, loading, fetchPlaylists, createPlaylist } = usePlaylistStore();
  const addNotification = useUIStore((s) => s.addNotification);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');

  useEffect(() => {
    void fetchPlaylists();
  }, [fetchPlaylists]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createPlaylist({ name: name.trim(), description: description.trim() });
      setName('');
      setDescription('');
      setCreating(false);
    } catch (err) {
      addNotification({ type: 'error', message: errorMessage(err) });
    }
  };

  const newButton = (
    <Button onClick={() => setCreating(true)}>
      <Plus size={16} />
      New playlist
    </Button>
  );

  return (
    <div>
      <div className="mb-6 flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">Playlists</h1>
        {playlists.length > 0 && newButton}
      </div>

      {playlists.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {playlists.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onSelect(p)}
              className="glass flex items-center gap-4 p-4 rounded-2xl text-left hover:bg-white/[0.07] transition-colors"
            >
              <TrackArt track={{ title: p.name }} className="w-14 h-14" />
              <span className="min-w-0">
                <span className="block font-medium truncate">{p.name}</span>
                <span className="block text-sm text-zinc-500">{plural(p.track_count, 'song')}</span>
                {p.description && <span className="block text-xs text-zinc-400 truncate">{p.description}</span>}
              </span>
            </button>
          ))}
        </div>
      ) : loading ? (
        <div className="py-20">
          <LoadingSpinner />
        </div>
      ) : (
        <EmptyState icon={ListMusic} title="No playlists yet" action={newButton}>
          Group songs for a mood, a party or a set.
        </EmptyState>
      )}

      <Modal open={creating} onClose={() => setCreating(false)} title="New playlist">
        <form onSubmit={(e) => void handleCreate(e)} className="space-y-4">
          <label className="block text-sm text-zinc-300">
            <span className="mb-1.5 block">Name</span>
            <input
              autoFocus
              value={name}
              maxLength={500}
              onChange={(e) => setName(e.target.value)}
              className={TEXT_INPUT}
            />
          </label>
          <label className="block text-sm text-zinc-300">
            <span className="mb-1.5 block">Description (optional)</span>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              className={`${TEXT_INPUT} resize-none`}
            />
          </label>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setCreating(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={!name.trim()}>
              Create playlist
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

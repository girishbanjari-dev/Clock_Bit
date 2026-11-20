import { useEffect, useState } from 'react';
import { ListMusic, Plus } from 'lucide-react';
import { usePlaylistStore } from '../../stores/usePlaylistStore';
import { Card } from '../common/Card';
import { Button } from '../common/Button';
import { Modal } from '../common/Modal';
import type { Playlist } from '../../types';

interface PlaylistViewProps {
  onSelect?: (playlist: Playlist) => void;
}

export function PlaylistView({ onSelect }: PlaylistViewProps) {
  const { playlists, loading, fetchPlaylists, createPlaylist } = usePlaylistStore();
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');

  useEffect(() => {
    void fetchPlaylists();
  }, [fetchPlaylists]);

  const handleCreate = async () => {
    if (!name.trim()) return;
    await createPlaylist({ name: name.trim(), description: desc.trim() });
    setName('');
    setDesc('');
    setShowCreate(false);
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <ListMusic size={24} className="text-cyan-400" />
          <h1 className="text-2xl font-bold">Playlists</h1>
        </div>
        <Button onClick={() => setShowCreate(true)}>
          <Plus size={16} />
          New Playlist
        </Button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="animate-spin rounded-full border-2 border-white/10 border-t-indigo-500 w-6 h-6" />
        </div>
      ) : playlists.length === 0 ? (
        <Card>
          <p className="text-zinc-500 text-sm text-center py-10">
            No playlists yet. Create one to organize your music.
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {playlists.map((p) => (
            <Card
              key={p.id}
              onClick={() => onSelect?.(p)}
              className="cursor-pointer hover:border-indigo-500/30"
            >
              <div className="flex items-center gap-3 mb-2">
                <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-indigo-500/20 to-purple-500/20 flex items-center justify-center">
                  <ListMusic size={18} className="text-indigo-400" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold truncate">{p.name}</p>
                  <p className="text-xs text-zinc-500">{p.tracks?.length ?? 0} tracks</p>
                </div>
              </div>
              {p.description && (
                <p className="text-xs text-zinc-400 line-clamp-2">{p.description}</p>
              )}
            </Card>
          ))}
        </div>
      )}

      <Modal open={showCreate} onClose={() => setShowCreate(false)} title="Create Playlist">
        <div className="space-y-4">
          <div>
            <label className="text-xs text-zinc-400 mb-1 block">Name</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded-xl text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-indigo-500/50"
              placeholder="My playlist"
            />
          </div>
          <div>
            <label className="text-xs text-zinc-400 mb-1 block">Description</label>
            <textarea
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              rows={3}
              className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded-xl text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-indigo-500/50 resize-none"
              placeholder="Optional description"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setShowCreate(false)}>
              Cancel
            </Button>
            <Button onClick={() => void handleCreate()}>Create</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

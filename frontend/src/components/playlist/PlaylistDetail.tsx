import { ArrowLeft, Music, Play, Trash2 } from 'lucide-react';
import type { Playlist, Track } from '../../types';
import { Card } from '../common/Card';
import { Button } from '../common/Button';
import { usePlayerStore } from '../../stores/usePlayerStore';
import { usePlaylistStore } from '../../stores/usePlaylistStore';

interface PlaylistDetailProps {
  playlist: Playlist;
  onBack: () => void;
}

export function PlaylistDetail({ playlist, onBack }: PlaylistDetailProps) {
  const { currentTrack, play, togglePlay } = usePlayerStore();
  const { removeTrack, deletePlaylist } = usePlaylistStore();

  const playlistTracks: Track[] = (playlist.tracks || []).map((entry) => (entry as any).track || entry);

  const handlePlayAll = () => {
    if (playlistTracks.length > 0) {
      void play(playlistTracks[0], playlistTracks);
    }
  };

  const handleDeletePlaylist = async () => {
    if (window.confirm(`Are you sure you want to delete the playlist "${playlist.name}"?`)) {
      await deletePlaylist(playlist.id);
      onBack();
    }
  };

  const handleRemoveTrack = async (e: React.MouseEvent, trackId: number) => {
    e.stopPropagation();
    await removeTrack(playlist.id, trackId);
  };

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="sm" onClick={onBack}>
            <ArrowLeft size={16} />
            Back
          </Button>
          <h1 className="text-2xl font-bold">{playlist.name}</h1>
          <span className="text-xs text-zinc-500">
            {playlistTracks.length} {playlistTracks.length === 1 ? 'track' : 'tracks'}
          </span>
        </div>

        <div className="flex items-center gap-3">
          {playlistTracks.length > 0 && (
            <Button size="sm" onClick={handlePlayAll}>
              <Play size={15} />
              Play All
            </Button>
          )}
          <Button variant="danger" size="sm" onClick={() => void handleDeletePlaylist()}>
            <Trash2 size={15} />
            Delete Playlist
          </Button>
        </div>
      </div>

      {playlist.description && (
        <p className="text-sm text-zinc-400 mb-6">{playlist.description}</p>
      )}

      {playlistTracks.length === 0 ? (
        <Card>
          <p className="text-zinc-500 text-sm text-center py-10">
            This playlist is empty. Add tracks from the Library using the &ldquo;+&rdquo; button.
          </p>
        </Card>
      ) : (
        <div className="space-y-2">
          {playlistTracks.map((t, i) => {
            const isCurrent = currentTrack?.id === t.id;
            return (
              <Card
                key={t.id || i}
                onClick={() => {
                  if (isCurrent) {
                    void togglePlay();
                  } else {
                    void play(t, playlistTracks);
                  }
                }}
                className={`flex items-center gap-4 cursor-pointer transition-all group ${
                  isCurrent
                    ? 'border-indigo-500/50 bg-indigo-500/10'
                    : 'hover:border-indigo-500/30'
                }`}
              >
                <span className="text-xs text-zinc-500 w-6 text-right font-mono">{i + 1}</span>
                <div
                  className={`w-9 h-9 rounded-lg flex items-center justify-center transition-colors ${
                    isCurrent
                      ? 'gradient-accent text-white shadow-md'
                      : 'bg-white/5 text-zinc-400 group-hover:text-white'
                  }`}
                >
                  <Music size={16} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className={`text-sm font-medium truncate ${isCurrent ? 'text-indigo-400 font-semibold' : ''}`}>
                    {t.title}
                  </p>
                  <p className="text-xs text-zinc-500 truncate">{t.artist || 'Unknown Artist'}</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-xs text-zinc-500 tabular-nums">
                    {t.duration && t.duration > 0
                      ? `${Math.floor(t.duration / 60)}:${Math.floor(t.duration % 60)
                          .toString()
                          .padStart(2, '0')}`
                      : '—'}
                  </span>
                  <button
                    onClick={(e) => void handleRemoveTrack(e, t.id)}
                    className="opacity-0 group-hover:opacity-100 text-zinc-500 hover:text-red-400 transition-all p-1 cursor-pointer"
                    title="Remove from playlist"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

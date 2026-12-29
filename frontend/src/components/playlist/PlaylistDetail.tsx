import { useEffect, useState } from 'react';
import { ArrowLeft, ListMusic, Play, Trash2, WifiOff, X } from 'lucide-react';
import { errorMessage, getPlaylist } from '../../services/api';
import { usePlayerStore } from '../../stores/usePlayerStore';
import { usePlaylistStore } from '../../stores/usePlaylistStore';
import { useUIStore } from '../../stores/useUIStore';
import type { Playlist, Track } from '../../types';
import { formatDuration, formatTotal, plural } from '../../utils/format';
import { Button } from '../common/Button';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { EmptyState } from '../common/EmptyState';
import { IconButton } from '../common/IconButton';
import { LoadingSpinner } from '../common/LoadingSpinner';
import { TrackArt } from '../common/TrackArt';
import { TrackBadges } from '../common/TrackBadges';

interface PlaylistDetailProps {
  playlistId: number;
  onBack: () => void;
}

export function PlaylistDetail({ playlistId, onBack }: PlaylistDetailProps) {
  const currentId = usePlayerStore((s) => s.currentTrack?.id);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const { play, togglePlay } = usePlayerStore.getState();
  const { removeTrack, deletePlaylist } = usePlaylistStore.getState();
  const { addNotification, setActiveView } = useUIStore.getState();

  const [playlist, setPlaylist] = useState<Playlist | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const [version, setVersion] = useState(0);
  const reload = () => setVersion((v) => v + 1);

  useEffect(() => {
    let cancelled = false;
    getPlaylist(playlistId).then(
      (loaded) => {
        if (cancelled) return;
        setPlaylist(loaded);
        setError(null);
      },
      (err) => {
        if (!cancelled) setError(errorMessage(err));
      }
    );
    return () => {
      cancelled = true;
    };
  }, [playlistId, version]);

  const handleRemove = async (track: Track) => {
    try {
      await removeTrack(playlistId, track.id);
      reload();
    } catch (err) {
      addNotification({ type: 'error', message: errorMessage(err) });
    }
  };

  const handleDelete = async () => {
    try {
      await deletePlaylist(playlistId);
      onBack();
    } catch (err) {
      addNotification({ type: 'error', message: errorMessage(err) });
    }
  };

  const back = (
    <Button variant="ghost" size="sm" onClick={onBack} className="-ml-3 mb-3">
      <ArrowLeft size={16} />
      Playlists
    </Button>
  );

  if (!playlist) {
    return (
      <div>
        {back}
        {error ? (
          <EmptyState
            icon={WifiOff}
            title="This playlist could not be loaded"
            action={<Button onClick={reload}>Try again</Button>}
          >
            {error}
          </EmptyState>
        ) : (
          <div className="py-20">
            <LoadingSpinner />
          </div>
        )}
      </div>
    );
  }

  const { tracks } = playlist;

  return (
    <div>
      {back}
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight break-words">{playlist.name}</h1>
          {playlist.description && <p className="mt-1 text-sm text-zinc-400">{playlist.description}</p>}
          <p className="mt-1 text-sm text-zinc-500">
            {plural(tracks.length, 'song')}
            {tracks.length > 0 && ` · ${formatTotal(tracks.reduce((sum, t) => sum + (t.duration || 0), 0))}`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {tracks.length > 0 && (
            <Button onClick={() => void play(undefined, tracks)}>
              <Play size={16} fill="currentColor" />
              Play
            </Button>
          )}
          <Button variant="danger" onClick={() => setConfirmingDelete(true)}>
            <Trash2 size={16} />
            Delete
          </Button>
        </div>
      </div>

      {tracks.length === 0 ? (
        <EmptyState
          icon={ListMusic}
          title="This playlist is empty"
          action={
            <Button variant="secondary" onClick={() => setActiveView('library')}>
              Go to library
            </Button>
          }
        >
          Use the add to playlist button beside any song in your library.
        </EmptyState>
      ) : (
        <ol>
          {tracks.map((track, i) => {
            const isCurrent = track.id === currentId;
            return (
              <li
                key={track.id}
                className={`group flex items-center gap-3 px-2 py-2 rounded-xl ${
                  isCurrent ? 'bg-indigo-500/10' : 'hover:bg-white/[0.04]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => void (isCurrent ? togglePlay() : play(track, tracks))}
                  aria-label={`${isCurrent && isPlaying ? 'Pause' : 'Play'} ${track.title}`}
                  className="flex flex-1 items-center gap-3 min-w-0 text-left rounded-lg"
                >
                  <span className="w-6 text-right text-xs text-zinc-500 tabular-nums">{i + 1}</span>
                  <TrackArt track={track} playing={isCurrent && isPlaying} />
                  <span className="min-w-0">
                    <span className={`block text-sm font-medium truncate ${isCurrent ? 'text-indigo-300' : ''}`}>
                      {track.title}
                    </span>
                    <span className="block text-xs text-zinc-500 truncate">{track.artist}</span>
                  </span>
                </button>
                <span className="hidden sm:block">
                  <TrackBadges bpm={track.bpm} musicalKey={track.musicalKey} />
                </span>
                <span className="w-12 text-right text-xs text-zinc-500 tabular-nums">
                  {formatDuration(track.duration)}
                </span>
                <IconButton
                  label={`Remove ${track.title} from playlist`}
                  onClick={() => void handleRemove(track)}
                  className="sm:opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                >
                  <X size={16} />
                </IconButton>
              </li>
            );
          })}
        </ol>
      )}

      <ConfirmDialog
        open={confirmingDelete}
        title="Delete this playlist?"
        confirmLabel="Delete playlist"
        onConfirm={handleDelete}
        onClose={() => setConfirmingDelete(false)}
      >
        "{playlist.name}" will be deleted. The songs stay in your library.
      </ConfirmDialog>
    </div>
  );
}

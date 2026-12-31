import { memo } from 'react';
import { FileQuestionMark, ListEnd, ListPlus, Loader2, Pause, Play, Sparkles, Trash2 } from 'lucide-react';
import { analyzeTrack, errorMessage } from '../../services/api';
import { useLibraryStore } from '../../stores/useLibraryStore';
import { usePlayerStore } from '../../stores/usePlayerStore';
import { useUIStore } from '../../stores/useUIStore';
import type { Track } from '../../types';
import { formatDuration, scoreTone } from '../../utils/format';
import { IconButton } from '../common/IconButton';
import { TrackArt } from '../common/TrackArt';
import { TrackBadges } from '../common/TrackBadges';

interface TrackRowProps {
  track: Track;
  allTracks: Track[];
  onAddToPlaylist: (track: Track) => void;
  onDelete: (track: Track) => void;
}

// Selectors keep playback ticks from re-rendering every row in the library
export const TrackRow = memo(function TrackRow({ track, allTracks, onAddToPlaylist, onDelete }: TrackRowProps) {
  const isCurrent = usePlayerStore((s) => s.currentTrack?.id === track.id);
  const isPlaying = usePlayerStore((s) => s.isPlaying && s.currentTrack?.id === track.id);
  const canQueue = usePlayerStore((s) => s.currentTrack !== null && s.currentTrack.id !== track.id);
  const match = usePlayerStore((s) => s.recommendations.find((r) => r.track_id === track.id)?.overall_score);
  const addNotification = useUIStore((s) => s.addNotification);

  const handlePlay = () => {
    const { togglePlay, play } = usePlayerStore.getState();
    void (isCurrent ? togglePlay() : play(track, allTracks));
  };

  const handlePlayNext = async () => {
    await usePlayerStore.getState().insertAsNextTrack(track);
    addNotification({ type: 'success', message: `"${track.title}" plays next.` });
  };

  const handleAnalyze = async () => {
    try {
      await analyzeTrack(track.id);
      await useLibraryStore.getState().fetchTracks();
    } catch (err) {
      addNotification({ type: 'error', message: errorMessage(err) });
    }
  };

  const analyzing = track.analysisStatus === 'pending' || track.analysisStatus === 'processing';
  const reveal = 'sm:opacity-0 group-hover:opacity-100 group-focus-within:opacity-100';

  return (
    <tr
      data-row
      onDoubleClick={handlePlay}
      className={`group [&>td]:first:rounded-l-xl [&>td]:last:rounded-r-xl ${
        isCurrent ? '[&>td]:bg-white/[0.1]' : 'hover:[&>td]:bg-white/[0.06]'
      }`}
    >
      <td className="py-2 px-2">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handlePlay}
            aria-label={`${isPlaying ? 'Pause' : 'Play'} ${track.title}`}
            className="relative shrink-0 rounded-lg"
          >
            <TrackArt track={track} playing={isPlaying} />
            <span className="absolute inset-0 flex items-center justify-center rounded-lg bg-black/50 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100">
              {isPlaying ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
            </span>
          </button>
          <div className="min-w-0">
            <p className={`text-sm font-medium truncate ${isCurrent ? 'text-indigo-300' : ''}`}>{track.title}</p>
            <p className="text-xs text-zinc-400 truncate">{track.artist || 'Unknown Artist'}</p>
          </div>
        </div>
      </td>

      <td className="py-2 px-3 hidden sm:table-cell">
        {track.missing ? (
          <span
            title={track.filePath}
            className="inline-flex items-center gap-1.5 text-xs text-amber-300"
          >
            <FileQuestionMark size={14} />
            File not found
          </span>
        ) : track.bpm ? (
          <div className="flex items-center gap-1.5">
            <TrackBadges bpm={track.bpm} musicalKey={track.musicalKey} />
            {match !== undefined && !isCurrent && (
              <span
                title="How well this mixes with the current song"
                className={`px-1.5 py-0.5 rounded-md border text-[11px] font-semibold tabular-nums ${scoreTone(match)}`}
              >
                {Math.round(match)}%
              </span>
            )}
          </div>
        ) : analyzing ? (
          <span className="inline-flex items-center gap-1.5 text-xs text-zinc-500">
            <Loader2 size={13} className="animate-spin" />
            Analyzing
          </span>
        ) : (
          <button
            type="button"
            onClick={() => void handleAnalyze()}
            className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-white/[0.06] text-xs text-zinc-300 hover:bg-indigo-500/20 hover:text-indigo-200"
          >
            <Sparkles size={13} />
            Analyze
          </button>
        )}
      </td>

      <td className="py-2 px-3 hidden lg:table-cell">
        {track.energy != null && (
          <div className="flex items-center gap-2 text-xs text-zinc-400 tabular-nums">
            <div className="w-16 h-1.5 bg-white/10 rounded-full overflow-hidden">
              <div
                className="h-full bg-indigo-400 rounded-full"
                style={{ width: `${Math.min(100, Math.max(0, track.energy))}%` }}
              />
            </div>
            {Math.round(track.energy)}
          </div>
        )}
      </td>

      <td className="py-2 px-3 hidden sm:table-cell text-xs text-zinc-400 tabular-nums">
        <span title={track.format.toUpperCase()}>{formatDuration(track.duration)}</span>
      </td>

      <td className="py-2 pr-2">
        <div className={`flex items-center justify-end ${reveal}`}>
          {canQueue && (
            <IconButton label="Play next" onClick={() => void handlePlayNext()}>
              <ListEnd size={17} />
            </IconButton>
          )}
          <IconButton label="Add to playlist" onClick={() => onAddToPlaylist(track)}>
            <ListPlus size={17} />
          </IconButton>
          <IconButton label="Delete song" onClick={() => onDelete(track)} className="hover:text-red-300">
            <Trash2 size={16} />
          </IconButton>
        </div>
      </td>
    </tr>
  );
});

import { useState, useRef, useEffect } from 'react';
import { Play, Pause, Trash2, Plus, ListMusic, Check, Sparkles, ListPlus } from 'lucide-react';
import type { Track } from '../../types';
import { usePlayerStore } from '../../stores/usePlayerStore';
import { useLibraryStore } from '../../stores/useLibraryStore';
import { usePlaylistStore } from '../../stores/usePlaylistStore';
import { useUIStore } from '../../stores/useUIStore';
import { analyzeTrack } from '../../services/api';

function fmtDuration(s?: number | null): string {
  if (!s || s <= 0) return '—';
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, '0')}`;
}

interface TrackRowProps {
  track: Track;
  allTracks?: Track[];
  index?: number;
}

export function TrackRow({ track, allTracks, index }: TrackRowProps) {
  const { currentTrack, isPlaying, play, togglePlay, recommendations, insertAsNextTrack } = usePlayerStore();
  const deleteTrack = useLibraryStore((s) => s.deleteTrack);
  const { playlists, addTrack, fetchPlaylists } = usePlaylistStore();
  const addNotification = useUIStore((s) => s.addNotification);

  const [showPlaylistMenu, setShowPlaylistMenu] = useState(false);
  const [addedPlaylists, setAddedPlaylists] = useState<Record<number, boolean>>({});
  const menuRef = useRef<HTMLDivElement>(null);

  const isCurrent = currentTrack?.id === track.id;
  const matchRec = currentTrack && !isCurrent ? recommendations.find((r) => r.track_id === track.id) : null;

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setShowPlaylistMenu(false);
      }
    }
    if (showPlaylistMenu) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [showPlaylistMenu]);

  const handlePlayClick = () => {
    if (isCurrent) {
      void togglePlay();
    } else {
      void play(track, allTracks);
    }
  };

  const handleOpenPlaylistMenu = () => {
    void fetchPlaylists();
    setShowPlaylistMenu((prev) => !prev);
  };

  const handleAddToPlaylist = async (playlistId: number, playlistName: string) => {
    try {
      await addTrack(playlistId, track.id);
      setAddedPlaylists((prev) => ({ ...prev, [playlistId]: true }));
      addNotification({
        message: `Added "${track.title}" to "${playlistName}"`,
        type: 'success',
      });
      setTimeout(() => {
        setShowPlaylistMenu(false);
      }, 600);
    } catch {
      addNotification({
        message: `Failed to add track to playlist`,
        type: 'error',
      });
    }
  };

  const handleAnalyze = async () => {
    try {
      await analyzeTrack(track.id);
      addNotification({
        message: `Analysis queued for "${track.title}"`,
        type: 'info',
      });
    } catch {
      addNotification({
        message: `Failed to queue analysis`,
        type: 'error',
      });
    }
  };

  return (
    <tr
      className={`group border-b border-white/5 transition-colors ${
        isCurrent ? 'bg-indigo-500/10 hover:bg-indigo-500/15' : 'hover:bg-white/[0.03]'
      }`}
    >
      <td className="py-3 px-4 w-12 text-center">
        <button
          onClick={handlePlayClick}
          className={`w-8 h-8 rounded-full flex items-center justify-center transition-all cursor-pointer ${
            isCurrent
              ? 'gradient-accent text-white shadow-md shadow-indigo-500/30'
              : 'text-zinc-500 hover:text-white hover:bg-indigo-500/20'
          }`}
          title={isCurrent && isPlaying ? 'Pause' : 'Play'}
        >
          {isCurrent && isPlaying ? (
            <Pause size={14} />
          ) : (
            <Play size={14} className="ml-0.5" />
          )}
        </button>
      </td>
      <td className="py-3 px-4">
        <div className="flex items-center gap-2">
          {index !== undefined && (
            <span className="text-xs text-zinc-500 w-5 text-right font-mono">{index + 1}</span>
          )}
          <div className="min-w-0">
            <p className={`text-sm font-medium truncate ${isCurrent ? 'text-indigo-400 font-semibold' : ''}`}>
              {track.title}
            </p>
            <p className="text-xs text-zinc-500 truncate">{track.artist || 'Unknown Artist'}</p>
          </div>
        </div>
      </td>

      {/* BPM & Musical Key & Compatibility */}
      <td className="py-3 px-4">
        {track.bpm ? (
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-300 font-semibold">
              {Math.round(track.bpm)} BPM
            </span>
            {track.musicalKey && (
              <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-purple-500/15 text-purple-300 font-semibold">
                {track.musicalKey}
              </span>
            )}
            {matchRec && (
              <span
                className={`text-[10px] font-bold font-mono px-1.5 py-0.5 rounded border ${
                  matchRec.overall_score >= 85
                    ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                    : matchRec.overall_score >= 70
                    ? 'bg-indigo-500/15 border-indigo-500/30 text-indigo-300'
                    : 'bg-zinc-500/15 border-zinc-500/30 text-zinc-400'
                }`}
                title={`Transition Match: ${matchRec.rating} (${matchRec.recommendation})`}
              >
                {Math.round(matchRec.overall_score)}%
              </span>
            )}
          </div>
        ) : (
          <button
            onClick={() => void handleAnalyze()}
            className="inline-flex items-center gap-1 text-[11px] text-zinc-500 hover:text-indigo-400 bg-white/5 hover:bg-indigo-500/10 px-2 py-1 rounded-md transition-colors cursor-pointer"
            title="Start audio intelligence analysis"
          >
            <Sparkles size={12} className="text-indigo-400" />
            Analyze
          </button>
        )}
      </td>

      {/* Energy Level */}
      <td className="py-3 px-4">
        {track.energy !== undefined && track.energy !== null ? (
          <div className="flex items-center gap-2">
            <div className="w-16 h-1.5 bg-white/10 rounded-full overflow-hidden">
              <div
                className="h-full gradient-accent rounded-full"
                style={{ width: `${Math.min(100, Math.max(5, track.energy))}%` }}
              />
            </div>
            <span className="text-xs text-zinc-400 font-mono tabular-nums">
              {Math.round(track.energy)}%
            </span>
          </div>
        ) : (
          <span className="text-xs text-zinc-600">—</span>
        )}
      </td>

      {/* Duration */}
      <td className="py-3 px-4 text-xs text-zinc-400 tabular-nums">{fmtDuration(track.duration)}</td>

      {/* Format */}
      <td className="py-3 px-4">
        <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-md bg-white/5 text-zinc-400">
          {track.format}
        </span>
      </td>

      {/* Actions */}
      <td className="py-3 px-4 w-28">
        <div className="flex items-center gap-1.5 justify-end relative" ref={menuRef}>
          {/* Play Next (Queue for AutoMix) button */}
          {currentTrack && !isCurrent && (
            <button
              onClick={async () => {
                await insertAsNextTrack(track);
                addNotification({
                  message: `Queued "${track.title}" as Next Song for AutoMix`,
                  type: 'success',
                });
              }}
              className="opacity-0 group-hover:opacity-100 text-zinc-500 hover:text-cyan-400 transition-all cursor-pointer p-1 rounded hover:bg-white/5"
              title="Set as Next Song (Queue for AutoMix)"
            >
              <ListPlus size={15} />
            </button>
          )}

          {/* Add to Playlist button */}
          <button
            onClick={handleOpenPlaylistMenu}
            className="opacity-0 group-hover:opacity-100 text-zinc-500 hover:text-indigo-400 transition-all cursor-pointer p-1 rounded hover:bg-white/5"
            title="Add to Playlist"
          >
            <Plus size={15} />
          </button>

          {/* Playlist Dropdown */}
          {showPlaylistMenu && (
            <div className="absolute right-8 top-0 z-50 w-48 bg-[#181824] border border-white/10 rounded-xl shadow-xl shadow-black/50 p-2 text-xs">
              <p className="text-[10px] uppercase font-semibold text-zinc-400 px-2 py-1 mb-1">
                Add to Playlist
              </p>
              {playlists.length === 0 ? (
                <p className="text-zinc-500 px-2 py-2 text-center text-[11px]">
                  No playlists yet
                </p>
              ) : (
                <div className="max-h-36 overflow-y-auto space-y-0.5">
                  {playlists.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => void handleAddToPlaylist(p.id, p.name)}
                      className="w-full flex items-center justify-between px-2 py-1.5 rounded-lg hover:bg-white/10 text-left text-zinc-300 hover:text-white transition-colors cursor-pointer"
                    >
                      <span className="truncate flex items-center gap-1.5">
                        <ListMusic size={12} className="text-zinc-500 shrink-0" />
                        {p.name}
                      </span>
                      {addedPlaylists[p.id] && <Check size={12} className="text-green-400" />}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Delete button */}
          <button
            onClick={() => void deleteTrack(track.id)}
            className="opacity-0 group-hover:opacity-100 text-zinc-500 hover:text-red-400 transition-all cursor-pointer p-1 rounded hover:bg-white/5"
            title="Delete track"
          >
            <Trash2 size={14} />
          </button>
        </div>
      </td>
    </tr>
  );
}

import { Play, Trash2 } from 'lucide-react';
import type { Track } from '../../types';
import { usePlayerStore } from '../../stores/usePlayerStore';
import { useLibraryStore } from '../../stores/useLibraryStore';

function fmtDuration(s?: number | null): string {
  if (!s || s <= 0) return '—';
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, '0')}`;
}

function fmtSize(bytes?: number | null): string {
  if (!bytes) return '—';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

interface TrackRowProps {
  track: Track;
}

export function TrackRow({ track }: TrackRowProps) {
  const play = usePlayerStore((s) => s.play);
  const deleteTrack = useLibraryStore((s) => s.deleteTrack);

  return (
    <tr className="group border-b border-white/5 hover:bg-white/[0.03] transition-colors">
      <td className="py-3 px-4">
        <button
          onClick={() => play(track)}
          className="w-8 h-8 rounded-full flex items-center justify-center text-zinc-500 hover:text-white hover:bg-indigo-500/20 transition-all cursor-pointer"
        >
          <Play size={14} className="ml-0.5" />
        </button>
      </td>
      <td className="py-3 px-4">
        <p className="text-sm font-medium">{track.title}</p>
        <p className="text-xs text-zinc-500">{track.artist}</p>
      </td>
      <td className="py-3 px-4 text-xs text-zinc-400">{track.album || '—'}</td>
      <td className="py-3 px-4 text-xs text-zinc-400 tabular-nums">{fmtDuration(track.duration)}</td>
      <td className="py-3 px-4">
        <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-md bg-white/5 text-zinc-400">
          {track.format}
        </span>
      </td>
      <td className="py-3 px-4 text-xs text-zinc-500 tabular-nums">{fmtSize(track.fileSize)}</td>
      <td className="py-3 px-4">
        <button
          onClick={() => void deleteTrack(track.id)}
          className="opacity-0 group-hover:opacity-100 text-zinc-500 hover:text-red-400 transition-all cursor-pointer"
        >
          <Trash2 size={14} />
        </button>
      </td>
    </tr>
  );
}

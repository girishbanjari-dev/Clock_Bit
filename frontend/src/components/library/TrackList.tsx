import type { Track } from '../../types';
import { TrackRow } from './TrackRow';

interface TrackListProps {
  tracks: Track[];
}

export function TrackList({ tracks }: TrackListProps) {
  if (tracks.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-zinc-500">
        <p className="text-sm">No tracks in your library yet.</p>
        <p className="text-xs mt-1">Import some music to get started.</p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left">
        <thead>
          <tr className="text-[11px] uppercase tracking-wider text-zinc-500 border-b border-white/5">
            <th className="py-2 px-4 w-12" />
            <th className="py-2 px-4">Title</th>
            <th className="py-2 px-4">BPM / Key</th>
            <th className="py-2 px-4">Energy</th>
            <th className="py-2 px-4">Duration</th>
            <th className="py-2 px-4">Format</th>
            <th className="py-2 px-4 w-24 text-right">Actions</th>
          </tr>
        </thead>
        <tbody>
          {tracks.map((t, i) => (
            <TrackRow key={t.id} track={t} allTracks={tracks} index={i} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

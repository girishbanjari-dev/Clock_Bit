import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { useVisibleRows } from '../../hooks/useVisibleRows';
import { errorMessage } from '../../services/api';
import { useLibraryStore } from '../../stores/useLibraryStore';
import { usePlayerStore } from '../../stores/usePlayerStore';
import { useUIStore } from '../../stores/useUIStore';
import type { Track } from '../../types';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { AddToPlaylistModal } from './AddToPlaylistModal';
import { TrackRow } from './TrackRow';

type SortKey = 'title' | 'bpm' | 'energy' | 'duration';
type Sort = { key: SortKey; descending: boolean } | null;

/** Missing values always sort last, whichever way the column runs. */
function sortTracks(tracks: Track[], sort: Sort): Track[] {
  if (!sort) return tracks;
  const { key, descending } = sort;
  const direction = descending ? -1 : 1;
  return [...tracks].sort((a, b) => {
    const x = a[key] || null;
    const y = b[key] || null;
    if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
    return (typeof x === 'string' ? x.localeCompare(String(y)) : x - Number(y)) * direction;
  });
}

const COLUMNS: { key: SortKey; label: string; className: string }[] = [
  { key: 'title', label: 'Title', className: 'px-2' },
  { key: 'bpm', label: 'Tempo and key', className: 'px-3 hidden sm:table-cell w-44' },
  { key: 'energy', label: 'Energy', className: 'px-3 hidden lg:table-cell w-36' },
  { key: 'duration', label: 'Length', className: 'px-3 hidden sm:table-cell w-24' },
];

/** Tracks as a sortable table, newest first until a column is chosen. */
export function TrackList({ tracks }: { tracks: Track[] }) {
  const [sort, setSort] = useState<Sort>(null);
  const [addingTrack, setAddingTrack] = useState<Track | null>(null);
  const [deletingTrack, setDeletingTrack] = useState<Track | null>(null);
  const deleteTrack = useLibraryStore((s) => s.deleteTrack);
  const addNotification = useUIStore((s) => s.addNotification);

  const sorted = useMemo(() => sortTracks(tracks, sort), [tracks, sort]);
  const { listRef, start, end, before, after } = useVisibleRows<HTMLTableSectionElement>(sorted.length);

  // First click sorts, second reverses, third returns to newest first
  const handleSort = (key: SortKey) =>
    setSort((s) => (s?.key !== key ? { key, descending: false } : s.descending ? null : { key, descending: true }));

  const handleDelete = async (track: Track) => {
    try {
      await usePlayerStore.getState().forgetTrack(track.id);
      await deleteTrack(track.id);
      addNotification({ type: 'success', message: `${track.linked ? 'Removed' : 'Deleted'} "${track.title}".` });
    } catch (err) {
      addNotification({ type: 'error', message: errorMessage(err) });
    }
  };

  return (
    <>
      <table aria-rowcount={sorted.length + 1} className="w-full table-fixed text-left">
        <thead>
          <tr className="text-xs text-zinc-400 border-b border-white/[0.08]">
            {COLUMNS.map(({ key, label, className }) => (
              <th
                key={key}
                scope="col"
                className={`py-2.5 font-medium ${className}`}
                aria-sort={sort?.key === key ? (sort.descending ? 'descending' : 'ascending') : undefined}
              >
                <button
                  type="button"
                  onClick={() => handleSort(key)}
                  className={`inline-flex items-center gap-1 hover:text-white ${sort?.key === key ? 'text-white' : ''}`}
                >
                  {label}
                  {sort?.key === key && (sort.descending ? <ArrowDown size={13} /> : <ArrowUp size={13} />)}
                </button>
              </th>
            ))}
            <th scope="col" className="w-28 sm:w-32">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody ref={listRef}>
          {before > 0 && <tr aria-hidden style={{ height: before }} />}
          {sorted.slice(start, end).map((t) => (
            <TrackRow
              key={t.id}
              track={t}
              allTracks={sorted}
              onAddToPlaylist={setAddingTrack}
              onDelete={setDeletingTrack}
            />
          ))}
          {after > 0 && <tr aria-hidden style={{ height: after }} />}
        </tbody>
      </table>

      {addingTrack && <AddToPlaylistModal track={addingTrack} onClose={() => setAddingTrack(null)} />}
      {deletingTrack && (
        <ConfirmDialog
          open
          title={deletingTrack.linked ? 'Remove this song?' : 'Delete this song?'}
          confirmLabel={deletingTrack.linked ? 'Remove song' : 'Delete song'}
          onConfirm={() => handleDelete(deletingTrack)}
          onClose={() => setDeletingTrack(null)}
        >
          {deletingTrack.linked
            ? `"${deletingTrack.title}" leaves your library and playlists. The file stays on your computer.`
            : `"${deletingTrack.title}" and AutoMix's copy of the file will be deleted. This can't be undone.`}
        </ConfirmDialog>
      )}
    </>
  );
}

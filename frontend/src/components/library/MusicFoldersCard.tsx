/** Settings for where the songs are: the folders, and the copies AutoMix keeps. */

import { useCallback, useEffect, useState } from 'react';
import { Folder, RotateCw, Trash2, Unplug } from 'lucide-react';
import {
  deleteSpareCopies,
  errorMessage,
  getMusicFolders,
  removeMusicFolder,
  scanMusicFolders,
} from '../../services/api';
import { useLibraryStore } from '../../stores/useLibraryStore';
import { useUIStore } from '../../stores/useUIStore';
import type { MusicFolders } from '../../types';
import { formatBytes, plural } from '../../utils/format';
import { scanSummary } from '../../utils/scanSummary';
import { Button } from '../common/Button';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { IconButton } from '../common/IconButton';
import { AddMusicButtons } from './AddMusicButtons';

const SCAN_POLL_MS = 1500;

export function MusicFoldersCard() {
  const addNotification = useUIStore((s) => s.addNotification);
  const { watchScan, fetchTracks } = useLibraryStore.getState();
  const [state, setState] = useState<MusicFolders | null>(null);
  const [removing, setRemoving] = useState<MusicFolders['folders'][number] | null>(null);
  const [freeing, setFreeing] = useState(false);

  const load = useCallback(async () => {
    try {
      setState(await getMusicFolders());
    } catch (err) {
      addNotification({ type: 'error', message: errorMessage(err) });
    }
  }, [addNotification]);

  useEffect(() => {
    // Loaded in a timer, as an effect may not change the state right away
    const first = setTimeout(() => void load(), 0);
    return () => clearTimeout(first);
  }, [load]);
  const running = state?.scan.running ?? false;
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => void load(), SCAN_POLL_MS);
    return () => clearInterval(timer);
  }, [running, load]);

  const handleScan = async () => {
    try {
      await scanMusicFolders();
      watchScan();
      await load();
    } catch (err) {
      addNotification({ type: 'error', message: errorMessage(err) });
    }
  };

  const handleRemove = async () => {
    if (!removing) return;
    try {
      const removed = await removeMusicFolder(removing.id);
      addNotification({ type: 'success', message: `Took ${plural(removed, 'song')} out of your library.` });
      await Promise.all([load(), fetchTracks()]);
    } catch (err) {
      addNotification({ type: 'error', message: errorMessage(err) });
    }
  };

  const handleFree = async () => {
    try {
      const { count, bytes } = await deleteSpareCopies();
      addNotification({ type: 'success', message: `Deleted ${plural(count, 'copy')}, ${formatBytes(bytes)} in all.` });
      await load();
    } catch (err) {
      addNotification({ type: 'error', message: errorMessage(err) });
    }
  };

  const copies = state?.copies;
  const needed = copies ? copies.count - copies.spare_count : 0;
  const summary = state && scanSummary(state.scan);

  return (
    <>
      <div>
        <p className="text-sm text-zinc-300">
          Songs are played from these folders. AutoMix doesn't copy, move or change your files.
        </p>
        {state && state.folders.length > 0 && (
          <ul className="mt-3 -mx-2">
            {state.folders.map((folder) => (
              <li key={folder.id} className="flex items-center gap-3 px-2 py-1.5 rounded-xl hover:bg-white/[0.06]">
                {folder.available ? (
                  <Folder size={18} className="shrink-0 text-indigo-200" />
                ) : (
                  <Unplug size={18} className="shrink-0 text-amber-300" />
                )}
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-medium truncate" title={folder.path}>
                    {folder.path}
                  </span>
                  <span className="block text-xs text-zinc-300">
                    {folder.available
                      ? plural(folder.song_count, 'song')
                      : 'Not found. If it is on another drive, connect it and scan again.'}
                  </span>
                </span>
                <IconButton label={`Remove ${folder.path}`} onClick={() => setRemoving(folder)}>
                  <Trash2 size={16} />
                </IconButton>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <AddMusicButtons onAdded={() => void load()} />
          {state && state.folders.length > 0 && (
            <Button variant="ghost" disabled={running} onClick={() => void handleScan()}>
              <RotateCw size={15} className={running ? 'animate-spin' : ''} />
              Scan again
            </Button>
          )}
        </div>
        {summary && (
          <p role="status" className="mt-3 text-sm text-zinc-300 tabular-nums">
            {summary}
          </p>
        )}
      </div>

      {copies && copies.count > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <div className="flex-1 basis-72">
            <p className="text-sm font-medium">Copies take up {formatBytes(copies.bytes)}</p>
            <p className="text-sm text-zinc-300">
              {copies.spare_count > 0
                ? `${plural(copies.spare_count, 'song')} now ${copies.spare_count === 1 ? 'plays' : 'play'} from your own files, so ${copies.spare_count === 1 ? 'its copy is' : 'their copies are'} not needed.`
                : ''}
              {copies.spare_count > 0 && needed > 0 && ' '}
              {needed > 0 &&
                `AutoMix still needs ${plural(needed, 'copy')}. If you have the original files too, add their folder, and the originals are played instead.`}
            </p>
          </div>
          {copies.spare_count > 0 && (
            <Button variant="secondary" disabled={running} onClick={() => setFreeing(true)}>
              Free up {formatBytes(copies.spare_bytes)}
            </Button>
          )}
        </div>
      )}

      <ConfirmDialog
        open={removing !== null}
        title="Remove this folder?"
        confirmLabel="Remove folder"
        onConfirm={handleRemove}
        onClose={() => setRemoving(null)}
      >
        Its songs leave your library and playlists. The files in {removing?.path} stay as they are.
      </ConfirmDialog>
      <ConfirmDialog
        open={freeing}
        title={`Delete ${plural(copies?.spare_count ?? 0, 'copy')}?`}
        confirmLabel="Delete copies"
        onConfirm={handleFree}
        onClose={() => setFreeing(false)}
      >
        AutoMix deletes only its own copies, of songs whose identical original is in your folders. After that, moving or
        deleting an original makes the song unplayable here.
      </ConfirmDialog>
    </>
  );
}

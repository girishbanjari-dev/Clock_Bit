/** Adds a folder or single songs. They are played from where they are, not copied. */

import { useState } from 'react';
import axios from 'axios';
import { FolderPlus, Loader2, Music2 } from 'lucide-react';
import { addMusicFiles, addMusicFolder, chooseMusic, errorMessage } from '../../services/api';
import { useLibraryStore } from '../../stores/useLibraryStore';
import { useUIStore } from '../../stores/useUIStore';
import { plural } from '../../utils/format';
import { Button } from '../common/Button';
import { Modal } from '../common/Modal';
import { TEXT_INPUT } from '../common/styles';

interface AddMusicButtonsProps {
  /** Called once something was added. */
  onAdded?: () => void;
}

export function AddMusicButtons({ onAdded }: AddMusicButtonsProps) {
  const addNotification = useUIStore((s) => s.addNotification);
  const watchScan = useLibraryStore((s) => s.watchScan);
  const [choosing, setChoosing] = useState<'folder' | 'files' | null>(null);
  // Shown where the system's window can't be opened
  const [typing, setTyping] = useState(false);
  const [path, setPath] = useState('');

  const added = (what: string) => {
    addNotification({ type: 'success', message: `Adding ${what}. The files stay where they are.` });
    watchScan();
    onAdded?.();
  };

  const handleChoose = async (kind: 'folder' | 'files') => {
    setChoosing(kind);
    try {
      const paths = await chooseMusic(kind);
      if (paths.length === 0) return;
      if (kind === 'folder') await addMusicFolder(paths[0]);
      else await addMusicFiles(paths);
      added(kind === 'folder' ? `the songs in ${paths[0]}` : plural(paths.length, 'song'));
    } catch (err) {
      addNotification({ type: 'error', message: errorMessage(err) });
      if (kind === 'folder' && axios.isAxiosError(err) && err.response?.status === 503) setTyping(true);
    } finally {
      setChoosing(null);
    }
  };

  const handleTyped = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await addMusicFolder(path);
      setTyping(false);
      setPath('');
      added(`the songs in ${path}`);
    } catch (err) {
      addNotification({ type: 'error', message: errorMessage(err) });
    }
  };

  return (
    <>
      <Button variant="secondary" disabled={choosing !== null} onClick={() => void handleChoose('files')}>
        {choosing === 'files' ? <Loader2 size={16} className="animate-spin" /> : <Music2 size={16} />}
        Add songs
      </Button>
      <Button disabled={choosing !== null} onClick={() => void handleChoose('folder')}>
        {choosing === 'folder' ? <Loader2 size={16} className="animate-spin" /> : <FolderPlus size={16} />}
        Add folder
      </Button>

      <Modal open={typing} onClose={() => setTyping(false)} title="Add a music folder">
        <form onSubmit={(e) => void handleTyped(e)} className="space-y-5">
          <label className="block text-sm text-zinc-300">
            <span className="mb-1.5 block">Full path of the folder</span>
            <input
              autoFocus
              value={path}
              placeholder="D:\Music"
              onChange={(e) => setPath(e.target.value)}
              className={TEXT_INPUT}
            />
          </label>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setTyping(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={!path.trim()}>
              Add folder
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}

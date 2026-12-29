import { useRef, useState } from 'react';
import { Loader2, Upload } from 'lucide-react';
import { errorMessage } from '../../services/api';
import { useLibraryStore } from '../../stores/useLibraryStore';
import { useUIStore } from '../../stores/useUIStore';
import { plural } from '../../utils/format';
import { Button } from '../common/Button';

const ACCEPTED = '.mp3,.wav,.flac';

export function ImportButton() {
  const inputRef = useRef<HTMLInputElement>(null);
  const importTrack = useLibraryStore((s) => s.importTrack);
  const addNotification = useUIStore((s) => s.addNotification);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);

  const handleFiles = async (files: File[]) => {
    let imported = 0;
    for (const [done, file] of files.entries()) {
      setProgress({ done, total: files.length });
      try {
        await importTrack(file);
        imported++;
      } catch (err) {
        addNotification({ type: 'error', message: `${file.name}: ${errorMessage(err)}` });
      }
    }
    setProgress(null);
    if (imported > 0) {
      addNotification({
        type: 'success',
        message: `Imported ${plural(imported, 'song')}. Tempo and key appear once analysis finishes.`,
      });
    }
  };

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPTED}
        multiple
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = ''; // Lets the same file be picked again
          void handleFiles(files);
        }}
      />
      <Button disabled={progress !== null} onClick={() => inputRef.current?.click()}>
        {progress ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />}
        {progress ? `Importing ${progress.done + 1} of ${progress.total}` : 'Import'}
      </Button>
    </>
  );
}

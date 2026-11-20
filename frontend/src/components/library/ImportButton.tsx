import { useRef } from 'react';
import { Upload } from 'lucide-react';
import { useLibraryStore } from '../../stores/useLibraryStore';
import { useUIStore } from '../../stores/useUIStore';
import { Button } from '../common/Button';

const ACCEPTED = '.mp3,.wav,.flac';

export function ImportButton() {
  const inputRef = useRef<HTMLInputElement>(null);
  const importTrack = useLibraryStore((s) => s.importTrack);
  const addNotification = useUIStore((s) => s.addNotification);

  const handleFiles = async (files: FileList | null) => {
    if (!files) return;
    for (const file of Array.from(files)) {
      try {
        await importTrack(file);
        addNotification({ message: `Imported "${file.name}"`, type: 'success' });
      } catch {
        addNotification({ message: `Failed to import "${file.name}"`, type: 'error' });
      }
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
        onChange={(e) => void handleFiles(e.target.files)}
      />
      <Button onClick={() => inputRef.current?.click()}>
        <Upload size={16} />
        Import Music
      </Button>
    </>
  );
}

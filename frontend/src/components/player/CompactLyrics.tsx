import { useEffect, useState } from 'react';
import { usePlayerStore } from '../../stores/usePlayerStore';
import { lyricsSyncEngine, type LyricsSyncState } from '../../audio/LyricsSyncEngine';

/** The line being sung right now, or other text while nobody sings. */
export function CompactLyrics({ fallback }: { fallback: string }) {
  const [{ activeLine, activeWordIndex }, setSyncState] = useState<LyricsSyncState>(() =>
    lyricsSyncEngine.getCurrentState()
  );
  useEffect(() => lyricsSyncEngine.subscribe(setSyncState), []);
  const isPlaying = usePlayerStore((s) => s.isPlaying);

  if (!isPlaying || !activeLine?.text) {
    return <p className="text-xs leading-snug text-zinc-300 truncate">{fallback}</p>;
  }
  return (
    <p title={fallback} className="text-xs leading-snug text-indigo-100 truncate">
      {activeLine.words?.length
        ? activeLine.words.map((word, i) => (
            <span key={i} className={i <= activeWordIndex ? 'text-white' : 'text-zinc-400'}>
              {word.text}{' '}
            </span>
          ))
        : activeLine.text}
    </p>
  );
}

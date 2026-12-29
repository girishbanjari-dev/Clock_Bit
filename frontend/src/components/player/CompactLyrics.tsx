import { useEffect, useState } from 'react';
import { usePlayerStore } from '../../stores/usePlayerStore';
import { useUIStore } from '../../stores/useUIStore';
import { lyricsSyncEngine, type LyricsSyncState } from '../../audio/LyricsSyncEngine';

/** The lyric being sung right now, above the player controls. */
export function CompactLyrics() {
  const currentLyrics = usePlayerStore((s) => s.currentLyrics);
  const setLyricsOpen = useUIStore((s) => s.setLyricsOpen);
  const [syncState, setSyncState] = useState<LyricsSyncState>(() => lyricsSyncEngine.getCurrentState());

  // This component is always mounted, so it feeds the engine for the lyrics panel too
  useEffect(() => {
    lyricsSyncEngine.setLines(currentLyrics?.lines ?? []);
  }, [currentLyrics]);

  useEffect(() => lyricsSyncEngine.subscribe(setSyncState), []);

  const { activeLine, activeWordIndex } = syncState;

  // Always takes up its line, so the player keeps its height as lyrics come and go
  return (
    <div className="hidden md:flex justify-center w-full h-5">
      {activeLine?.text && (
        <button
          type="button"
          onClick={() => setLyricsOpen(true)}
          title="Open lyrics"
          className="max-w-full truncate text-xs text-zinc-300 hover:text-white"
        >
          {activeLine.words?.length
            ? activeLine.words.map((word, i) => (
                <span key={i} className={i <= activeWordIndex ? 'text-indigo-200' : 'text-zinc-500'}>
                  {word.text}{' '}
                </span>
              ))
            : activeLine.text}
        </button>
      )}
    </div>
  );
}

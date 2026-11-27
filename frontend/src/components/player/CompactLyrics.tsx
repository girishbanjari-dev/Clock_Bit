import { useEffect, useState } from 'react';
import { Mic2, Music } from 'lucide-react';
import { usePlayerStore } from '../../stores/usePlayerStore';
import { useUIStore } from '../../stores/useUIStore';
import { lyricsSyncEngine, type LyricsSyncState } from '../../audio/LyricsSyncEngine';

export function CompactLyrics() {
  const { currentTrack, currentLyrics, isPlaying } = usePlayerStore();
  const { lyricsOpen, toggleLyrics } = useUIStore();

  const [syncState, setSyncState] = useState<LyricsSyncState>(() =>
    lyricsSyncEngine.getCurrentState()
  );

  // Sync lines to syncEngine whenever currentLyrics changes
  useEffect(() => {
    if (currentLyrics?.lines) {
      lyricsSyncEngine.setLines(currentLyrics.lines);
    } else {
      lyricsSyncEngine.setLines([]);
    }
  }, [currentLyrics]);

  // Subscribe to animation-frame sync updates
  useEffect(() => {
    const unsubscribe = lyricsSyncEngine.subscribe((state) => {
      setSyncState(state);
    });
    return unsubscribe;
  }, []);

  // Hide compact bar if lyrics drawer is open or no track is active
  if (lyricsOpen || !currentTrack) {
    return null;
  }

  const activeLine = syncState.activeLine;
  const nextLine = syncState.nextLine;

  return (
    <div
      onClick={toggleLyrics}
      title="Click to expand synchronized lyrics view"
      className="group flex items-center gap-2 max-w-md w-full px-3 py-0.5 rounded-full bg-white/[0.04] hover:bg-white/[0.08] border border-white/5 hover:border-indigo-500/30 cursor-pointer transition-all duration-200 select-none -mb-0.5"
    >
      <div className="shrink-0 text-indigo-400 group-hover:text-indigo-300 transition-colors">
        {currentLyrics?.instrumental ? (
          <Music size={12} className={isPlaying ? 'animate-bounce' : ''} />
        ) : (
          <Mic2 size={12} className={isPlaying ? 'animate-pulse' : ''} />
        )}
      </div>

      <div className="flex-1 min-w-0 flex items-center justify-center overflow-hidden h-4">
        {currentLyrics?.instrumental ? (
          <span className="text-[11px] font-medium text-zinc-400 italic">
            ♪ Instrumental ♪
          </span>
        ) : activeLine ? (
          <div className="flex items-center gap-1.5 truncate">
            {/* If line has word-level timestamps */}
            {activeLine.words && activeLine.words.length > 0 ? (
              <span className="text-[11px] font-medium truncate">
                {activeLine.words.map((w, i) => {
                  const isWordActive = i === syncState.activeWordIndex;
                  const isWordPast =
                    syncState.activeWordIndex !== -1 && i < syncState.activeWordIndex;
                  return (
                    <span
                      key={`${w.time}-${i}`}
                      className={`transition-colors duration-150 mr-1 ${
                        isWordActive
                          ? 'text-white font-bold drop-shadow-[0_0_8px_rgba(99,102,241,0.8)]'
                          : isWordPast
                          ? 'text-indigo-200 font-semibold'
                          : 'text-zinc-400'
                      }`}
                    >
                      {w.text}
                    </span>
                  );
                })}
              </span>
            ) : (
              <span className="text-[11px] font-medium text-white truncate drop-shadow-[0_0_6px_rgba(99,102,241,0.5)]">
                {activeLine.text || '♪'}
              </span>
            )}

            {nextLine && (
              <span className="text-[10px] text-zinc-500 truncate hidden md:inline ml-1">
                • {nextLine.text}
              </span>
            )}
          </div>
        ) : currentLyrics?.plain_lyrics ? (
          <span className="text-[11px] text-zinc-400 truncate">
            {currentLyrics.plain_lyrics.split('\n')[0] || 'Plain lyrics available'}
          </span>
        ) : (
          <span className="text-[10px] text-zinc-500 truncate group-hover:text-zinc-400 transition-colors">
            Tap for Live Synced Lyrics
          </span>
        )}
      </div>
    </div>
  );
}

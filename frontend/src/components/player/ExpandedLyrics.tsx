import { useEffect, useRef, useState, useCallback } from 'react';
import {
  Mic2,
  X,
  RotateCw,
  Search,
  Music,
  ExternalLink,
  Check,
  ArrowDownCircle,
  Plus,
  Minus,
  RotateCcw,
} from 'lucide-react';
import { usePlayerStore } from '../../stores/usePlayerStore';
import { useUIStore } from '../../stores/useUIStore';
import { errorMessage, saveCustomLyrics, searchLyrics } from '../../services/api';
import { lyricsSyncEngine, type LyricsSyncState } from '../../audio/LyricsSyncEngine';
import { formatTime } from '../../utils/format';
import { Drawer } from '../common/Drawer';
import { EmptyState } from '../common/EmptyState';
import { IconButton } from '../common/IconButton';
import { TrackArt } from '../common/TrackArt';

export function ExpandedLyrics() {
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const currentLyrics = usePlayerStore((s) => s.currentLyrics);
  const loadingLyrics = usePlayerStore((s) => s.loadingLyrics);
  const lyricsError = usePlayerStore((s) => s.lyricsError);
  const { seek, fetchCurrentTrackLyrics, setCurrentLyrics } = usePlayerStore.getState();

  const { lyricsOpen, setLyricsOpen, addNotification } = useUIStore();

  const [syncState, setSyncState] = useState<LyricsSyncState>(() =>
    lyricsSyncEngine.getCurrentState()
  );

  // Manual search states
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [searching, setSearching] = useState(false);
  // The song being searched for, so the panel closes when the next one starts
  const [searchTrackId, setSearchTrackId] = useState<number | null>(null);
  const showSearch = currentTrack !== null && searchTrackId === currentTrack.id;

  // Auto-scroll pause/resume states
  const [userIsScrolling, setUserIsScrolling] = useState(false);
  const scrollTimeoutRef = useRef<number | null>(null);

  const activeLineRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  // Subscribe to syncEngine ticks
  useEffect(() => {
    const unsubscribe = lyricsSyncEngine.subscribe((state) => {
      setSyncState(state);
    });
    return unsubscribe;
  }, []);

  const close = useCallback(() => setLyricsOpen(false), [setLyricsOpen]);

  // Auto-scroll handler: scrolls active line to center unless user manually intervened
  const scrollToActiveLine = useCallback((behavior: ScrollBehavior = 'smooth') => {
    if (activeLineRef.current && scrollContainerRef.current) {
      activeLineRef.current.scrollIntoView({
        behavior,
        block: 'center',
      });
    }
  }, []);

  useEffect(() => {
    if (!userIsScrolling) {
      scrollToActiveLine('smooth');
    }
  }, [syncState.activeLineIndex, userIsScrolling, lyricsOpen, scrollToActiveLine]);

  // Wheel and touch only: auto-scrolling fires scroll events of its own
  const handleUserScroll = () => {
    setUserIsScrolling(true);
    if (scrollTimeoutRef.current) {
      window.clearTimeout(scrollTimeoutRef.current);
    }
    // Automatically re-enable auto-scroll after 5 seconds of inactivity
    scrollTimeoutRef.current = window.setTimeout(() => {
      setUserIsScrolling(false);
    }, 5000);
  };

  const resumeAutoScroll = () => {
    setUserIsScrolling(false);
    if (scrollTimeoutRef.current) {
      window.clearTimeout(scrollTimeoutRef.current);
    }
    scrollToActiveLine('smooth');
  };

  // Timing Offset Adjustments
  const handleOffsetAdjust = (deltaMs: number) => {
    lyricsSyncEngine.adjustOffset(deltaMs);
  };

  const handleOffsetReset = () => {
    lyricsSyncEngine.resetOffset();
  };

  // Search LRCLIB
  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setSearching(true);
    try {
      const res = await searchLyrics(searchQuery.trim());
      setSearchResults(res || []);
    } catch {
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  };

  const handleSelectSearchResult = async (result: any) => {
    if (!currentTrack) return;
    try {
      const saved = await saveCustomLyrics({
        track_id: currentTrack.id,
        plain_lyrics: result.plainLyrics,
        synced_lyrics: result.syncedLyrics,
        instrumental: result.instrumental,
      });
      setCurrentLyrics(saved);
      setSearchTrackId(null);
      addNotification({
        type: 'success',
        message: `Using lyrics from "${result.trackName}".`,
      });
    } catch (err) {
      addNotification({ type: 'error', message: errorMessage(err) });
    }
  };

  const toggleSearch = () => {
    if (showSearch || !currentTrack) {
      setSearchTrackId(null);
      return;
    }
    setSearchQuery(`${currentTrack.title} ${currentTrack.artist || ''}`.trim());
    setSearchResults([]);
    setSearchTrackId(currentTrack.id);
  };

  if (!lyricsOpen) return null;

  const lines = currentLyrics?.lines ?? [];
  const activeIndex = syncState.activeLineIndex;
  const activeWordIndex = syncState.activeWordIndex;
  const offsetMs = syncState.offsetMs;

  return (
    <Drawer label="Lyrics" onClose={close} width="max-w-2xl">
        <header className="flex items-center justify-between gap-4 px-6 pt-5 pb-4">
          <div className="flex items-center gap-3 min-w-0">
            <TrackArt track={currentTrack} className="w-11 h-11" />
            <div className="min-w-0">
              <h2 className="text-lg font-semibold truncate">{currentTrack?.title ?? 'Lyrics'}</h2>
              <p className="text-xs text-zinc-400 truncate">
                {currentTrack ? currentTrack.artist || 'Unknown Artist' : 'Play a song to see its lyrics'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {currentTrack && (
              <>
                <IconButton label="Reload lyrics" onClick={() => void fetchCurrentTrackLyrics(true)}>
                  <RotateCw size={16} className={loadingLyrics ? 'animate-spin' : ''} />
                </IconButton>
                <IconButton label="Search for other lyrics" active={showSearch} onClick={toggleSearch}>
                  <Search size={16} />
                </IconButton>
              </>
            )}
            <IconButton label="Close lyrics" onClick={close}>
              <X size={18} />
            </IconButton>
          </div>
        </header>

        {/* Timing Offset Control Bar */}
        {lines.length > 0 && (
          <div className="px-5 py-2 bg-black/30 border-b border-white/5 flex items-center justify-between text-xs">
            <div className="flex items-center gap-2 text-zinc-400">
              <span className="text-[11px] font-medium text-zinc-400">Timing</span>
              <span
                className={`font-mono text-[11px] px-2 py-0.5 rounded-full border ${
                  offsetMs === 0
                    ? 'bg-zinc-800 text-zinc-400 border-zinc-700'
                    : offsetMs > 0
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                    : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                }`}
              >
                {offsetMs > 0 ? `+${offsetMs} ms` : `${offsetMs} ms`}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                onClick={() => handleOffsetAdjust(-250)}
                className="px-2 py-1 rounded bg-white/5 hover:bg-white/10 text-zinc-300 hover:text-white transition-colors flex items-center gap-1 text-[11px] cursor-pointer"
                title="Delay lyrics by 250ms"
              >
                <Minus size={11} /> 250ms
              </button>
              {offsetMs !== 0 && (
                <button
                  onClick={handleOffsetReset}
                  className="px-2 py-1 rounded bg-white/5 hover:bg-white/10 text-zinc-400 hover:text-zinc-200 transition-colors flex items-center gap-1 text-[11px] cursor-pointer"
                  title="Reset offset to 0ms"
                >
                  <RotateCcw size={11} /> Reset
                </button>
              )}
              <button
                onClick={() => handleOffsetAdjust(250)}
                className="px-2 py-1 rounded bg-white/5 hover:bg-white/10 text-zinc-300 hover:text-white transition-colors flex items-center gap-1 text-[11px] cursor-pointer"
                title="Advance lyrics by 250ms"
              >
                <Plus size={11} /> 250ms
              </button>
            </div>
          </div>
        )}

        {/* Manual Search Modal / Section */}
        {showSearch && (
          <div className="p-4 bg-white/[0.03] border-b border-white/10">
            <form onSubmit={handleSearch} className="flex gap-2">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search lyrics on LRCLIB (e.g. Queen Bohemian Rhapsody)..."
                className="flex-1 bg-black/50 border border-white/10 rounded-lg px-3.5 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-indigo-500"
              />
              <button
                type="submit"
                disabled={searching}
                className="px-4 py-2 gradient-accent text-white rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {searching ? 'Searching...' : 'Search'}
              </button>
            </form>

            {searchResults.length > 0 && (
              <div className="mt-3 max-h-52 overflow-y-auto space-y-1.5 pr-1">
                {searchResults.map((r) => (
                  <div
                    key={r.id}
                    onClick={() => void handleSelectSearchResult(r)}
                    className="flex items-center justify-between p-2.5 rounded-lg bg-white/[0.03] hover:bg-white/[0.08] border border-white/5 cursor-pointer transition-colors"
                  >
                    <div className="min-w-0 pr-3">
                      <p className="text-xs font-semibold text-white truncate">{r.trackName}</p>
                      <p className="text-[10px] text-zinc-400 truncate">
                        {r.artistName} · {r.albumName || 'Single'}
                        {r.duration ? ` · ${Math.floor(r.duration / 60)}:${Math.round(r.duration % 60).toString().padStart(2, '0')}` : ''}
                      </p>
                    </div>
                    <div className="shrink-0 flex items-center gap-1.5">
                      {r.syncedLyrics ? (
                        <span className="text-[9px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-semibold border border-emerald-500/30">
                          Synced
                        </span>
                      ) : (
                        <span className="text-[9px] px-2 py-0.5 rounded-full bg-zinc-500/20 text-zinc-400 font-medium">
                          Plain
                        </span>
                      )}
                      <Check size={14} className="text-indigo-400 ml-1" />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Content Area */}
        <div
          ref={scrollContainerRef}
          onWheel={handleUserScroll}
          onTouchMove={handleUserScroll}
          className="flex-1 overflow-y-auto p-6 md:p-10 space-y-6 scroll-smooth relative select-none"
        >
          {!currentTrack ? (
            <EmptyState icon={Mic2} title="Nothing playing">
              Play a song and its lyrics will follow along here.
            </EmptyState>
          ) : loadingLyrics ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-24 text-zinc-400">
              <div className="w-12 h-12 border-2 border-indigo-500/30 border-t-indigo-500 rounded-full animate-spin mb-4" />
              <p className="text-sm font-semibold text-zinc-200">Finding lyrics…</p>
                          </div>
          ) : currentLyrics?.instrumental ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-24 text-zinc-400">
              <div className="w-20 h-20 rounded-3xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400 mb-4 animate-pulse">
                <Music size={40} />
              </div>
              <h3 className="text-xl font-bold text-white">Instrumental Track</h3>
              <p className="text-xs text-zinc-400 mt-1.5 max-w-xs leading-relaxed">
                This track contains no vocals. Relax and enjoy the melodic mix.
              </p>
            </div>
          ) : lines.length > 0 ? (
            /* Synchronized lyrics with interactive seek & karaoke glowing */
            <div className="space-y-6 py-20">
              {lines.map((line, idx) => {
                const isActive = idx === activeIndex;
                const isPast = activeIndex !== -1 && idx < activeIndex;

                return (
                  <div
                    key={`${line.time}-${idx}`}
                    ref={isActive ? activeLineRef : null}
                    onClick={() => seek(line.time)}
                    className={`transition-all duration-300 cursor-pointer rounded-2xl p-3.5 -mx-3.5 select-none relative group ${
                      isActive
                        ? 'text-white font-extrabold text-2xl md:text-3xl scale-[1.02] origin-left bg-white/[0.05] shadow-lg shadow-black/20 border border-white/10'
                        : isPast
                        ? 'text-zinc-500 font-semibold text-lg md:text-xl hover:text-zinc-300'
                        : 'text-zinc-400 font-semibold text-lg md:text-xl hover:text-zinc-200'
                    }`}
                  >
                    <div className="flex items-baseline justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {isActive && (
                          <span className="w-2.5 h-2.5 rounded-full bg-indigo-400 shrink-0" />
                        )}

                        {/* Word-level karaoke display if present */}
                        {line.words && line.words.length > 0 ? (
                          <p className="leading-relaxed flex flex-wrap gap-x-2">
                            {line.words.map((w, wIdx) => {
                              const isWordActive = isActive && wIdx === activeWordIndex;
                              const isWordPast = isActive && activeWordIndex !== -1 && wIdx < activeWordIndex;
                              return (
                                <span
                                  key={`${w.time}-${wIdx}`}
                                  className={`transition-all duration-150 ${
                                    isWordActive
                                      ? 'text-indigo-300 font-black drop-shadow-[0_0_12px_rgba(129,140,248,0.9)] scale-105 inline-block'
                                      : isWordPast
                                      ? 'text-white font-bold'
                                      : isActive
                                      ? 'text-zinc-400'
                                      : ''
                                  }`}
                                >
                                  {w.text}
                                </span>
                              );
                            })}
                          </p>
                        ) : (
                          <p
                            className={`leading-relaxed ${
                              isActive
                                ? 'text-transparent bg-clip-text bg-gradient-to-r from-white via-indigo-100 to-indigo-200 drop-shadow-[0_0_10px_rgba(99,102,241,0.4)]'
                                : ''
                            }`}
                          >
                            {line.text || '♪'}
                          </p>
                        )}
                      </div>

                      <span className="text-[10px] font-mono text-zinc-600 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                        {formatTime(line.time)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : currentLyrics?.plain_lyrics ? (
            /* Plain lyrics fallback */
            <div className="py-10">
              <div className="mb-4 p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-300">
                These lyrics are not timed, so they will not follow the song.
              </div>
              <div className="whitespace-pre-line text-zinc-300 leading-relaxed text-base font-medium">
                {currentLyrics.plain_lyrics}
              </div>
            </div>
          ) : (
            /* Empty state or Not found */
            <div className="h-full flex flex-col items-center justify-center text-center py-24 text-zinc-500">
              <Mic2 size={44} className="text-zinc-600 mb-3.5" />
              <p className="text-base font-bold text-zinc-200">
                {lyricsError ? 'Lyrics currently unavailable' : 'No lyrics found'}
              </p>
              <p className="text-xs text-zinc-500 mt-1 max-w-sm">
                {lyricsError
                  ? 'The lyrics service could not be reached. Check your connection and try again.'
                  : 'LRCLIB has no entry for this version of the song. Try searching with different words.'}
              </p>
              <div className="mt-5 flex items-center gap-3">
                <button
                  onClick={() => void fetchCurrentTrackLyrics(true)}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-white/10 hover:bg-white/15 text-white transition-colors cursor-pointer"
                >
                  <RotateCw size={13} />
                  <span>Retry</span>
                </button>
                <button
                  onClick={toggleSearch}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold gradient-accent text-white shadow-lg shadow-indigo-500/25 cursor-pointer"
                >
                  <Search size={13} />
                  <span>Search for lyrics</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Floating "Resume Auto-Scroll" button when user scrolled away */}
        {userIsScrolling && lines.length > 0 && activeIndex !== -1 && (
          <div className="absolute bottom-16 left-1/2 -translate-x-1/2 z-20">
            <button
              onClick={resumeAutoScroll}
              className="flex items-center gap-2 px-4 py-2 rounded-full bg-indigo-600 text-white text-xs font-semibold shadow-xl shadow-indigo-600/40 hover:bg-indigo-500 transition-all cursor-pointer"
            >
              <ArrowDownCircle size={15} />
              <span>Follow the song</span>
            </button>
          </div>
        )}

        {/* Footer info & LRCLIB Attribution */}
        <div className="p-3.5 px-5 border-t border-white/5 bg-white/[0.02] flex items-center justify-between text-[11px] text-zinc-500">
          <span>Click a line to jump to it</span>
          <a
            href="https://lrclib.net"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1 text-indigo-400 hover:text-indigo-300 transition-colors"
          >
            Lyrics from LRCLIB
            <ExternalLink size={10} />
          </a>
        </div>
    </Drawer>
  );
}

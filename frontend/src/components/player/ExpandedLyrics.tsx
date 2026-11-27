import { useEffect, useRef, useState, useCallback } from 'react';
import {
  Mic2,
  X,
  RotateCw,
  Search,
  Music,
  ExternalLink,
  Sparkles,
  Check,
  ArrowDownCircle,
  Plus,
  Minus,
  RotateCcw,
} from 'lucide-react';
import { usePlayerStore } from '../../stores/usePlayerStore';
import { useUIStore } from '../../stores/useUIStore';
import { searchLyrics, saveCustomLyrics } from '../../services/api';
import { lyricsSyncEngine, type LyricsSyncState } from '../../audio/LyricsSyncEngine';
import { formatLrcTime } from '../../audio/LRCParser';

export function ExpandedLyrics() {
  const {
    currentTrack,
    seek,
    currentLyrics,
    loadingLyrics,
    lyricsTrackId,
    lyricsError,
    fetchCurrentTrackLyrics,
  } = usePlayerStore();

  const { lyricsOpen, setLyricsOpen, addNotification } = useUIStore();

  const [syncState, setSyncState] = useState<LyricsSyncState>(() =>
    lyricsSyncEngine.getCurrentState()
  );

  // Manual search states
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [searching, setSearching] = useState(false);
  const [showSearch, setShowSearch] = useState(false);

  // Auto-scroll pause/resume states
  const [userIsScrolling, setUserIsScrolling] = useState(false);
  const scrollTimeoutRef = useRef<number | null>(null);

  const activeLineRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  // Update syncEngine lines when lyrics change
  useEffect(() => {
    if (currentLyrics?.lines) {
      lyricsSyncEngine.setLines(currentLyrics.lines);
    } else {
      lyricsSyncEngine.setLines([]);
    }
  }, [currentLyrics]);

  // Subscribe to syncEngine ticks
  useEffect(() => {
    const unsubscribe = lyricsSyncEngine.subscribe((state) => {
      setSyncState(state);
    });
    return unsubscribe;
  }, []);

  // Auto-fetch lyrics when drawer opens if not already attempted for this track
  useEffect(() => {
    if (lyricsOpen && currentTrack && lyricsTrackId !== currentTrack.id && !loadingLyrics) {
      void fetchCurrentTrackLyrics();
    }
  }, [lyricsOpen, currentTrack, lyricsTrackId, loadingLyrics, fetchCurrentTrackLyrics]);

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
  }, [syncState.activeLineIndex, userIsScrolling, scrollToActiveLine]);

  // Detect manual user scrolling
  const handleScroll = () => {
    // If scrolling while auto-scroll was active, mark user scrolling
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
      await saveCustomLyrics({
        track_id: currentTrack.id,
        plain_lyrics: result.plainLyrics,
        synced_lyrics: result.syncedLyrics,
        instrumental: result.instrumental,
      });
      await fetchCurrentTrackLyrics(true);
      setShowSearch(false);
      addNotification({
        type: 'success',
        message: `Linked lyrics from "${result.trackName}" to current track.`,
      });
    } catch (err) {
      console.error('Failed to save selected lyrics:', err);
    }
  };

  if (!lyricsOpen) return null;

  const lines = currentLyrics?.lines ?? [];
  const activeIndex = syncState.activeLineIndex;
  const activeWordIndex = syncState.activeWordIndex;
  const offsetMs = syncState.offsetMs;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/75 backdrop-blur-md transition-opacity"
        onClick={() => setLyricsOpen(false)}
      />

      {/* Drawer Panel */}
      <div className="relative w-full max-w-2xl bg-gradient-to-b from-[#131322] via-[#0f0f1b] to-[#0a0a12] border-l border-white/10 h-full flex flex-col shadow-2xl z-10 animate-in slide-in-from-right duration-200">
        {/* Header */}
        <div className="p-4 md:p-5 border-b border-white/10 flex items-center justify-between bg-white/[0.02]">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-xl gradient-accent flex items-center justify-center text-white shadow-lg shadow-indigo-500/25 shrink-0">
              <Mic2 size={22} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-base md:text-lg font-bold text-white tracking-tight truncate">
                  Synchronized Lyrics
                </h2>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 flex items-center gap-1 shrink-0">
                  <Sparkles size={10} />
                  LRCLIB
                </span>
                {currentLyrics?.has_word_sync && (
                  <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded-full bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 shrink-0">
                    Karaoke
                  </span>
                )}
              </div>
              <p className="text-xs text-zinc-400 truncate max-w-sm">
                {currentTrack ? `${currentTrack.title} — ${currentTrack.artist || 'Unknown Artist'}` : 'No Track Playing'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              onClick={() => void fetchCurrentTrackLyrics(true)}
              className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
              title="Refresh Lyrics from LRCLIB"
            >
              <RotateCw size={16} className={loadingLyrics ? 'animate-spin text-indigo-400' : ''} />
            </button>
            <button
              onClick={() => {
                setShowSearch(!showSearch);
                if (!showSearch && currentTrack) {
                  setSearchQuery(`${currentTrack.title} ${currentTrack.artist || ''}`.trim());
                }
              }}
              className={`p-2 rounded-lg transition-colors cursor-pointer ${
                showSearch ? 'text-indigo-400 bg-indigo-500/15' : 'text-zinc-400 hover:text-white hover:bg-white/5'
              }`}
              title="Search LRCLIB Manually"
            >
              <Search size={16} />
            </button>
            <button
              onClick={() => setLyricsOpen(false)}
              className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
              title="Close Lyrics"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Timing Offset Control Bar */}
        {lines.length > 0 && (
          <div className="px-5 py-2 bg-black/30 border-b border-white/5 flex items-center justify-between text-xs">
            <div className="flex items-center gap-2 text-zinc-400">
              <span className="text-[11px] font-medium text-zinc-400">Timing Sync:</span>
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
          <div className="p-4 bg-white/[0.03] border-b border-white/10 animate-in slide-in-from-top duration-150">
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
          onScroll={handleScroll}
          onWheel={handleScroll}
          onTouchMove={handleScroll}
          className="flex-1 overflow-y-auto p-6 md:p-10 space-y-6 scroll-smooth relative select-none"
        >
          {loadingLyrics ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-24 text-zinc-400">
              <div className="w-12 h-12 border-2 border-indigo-500/30 border-t-indigo-500 rounded-full animate-spin mb-4" />
              <p className="text-sm font-semibold text-zinc-200">Fetching synchronized lyrics...</p>
              <p className="text-xs text-zinc-500 mt-1">Connecting to LRCLIB open-source database</p>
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
                          <span className="w-2.5 h-2.5 rounded-full bg-indigo-400 shrink-0 shadow-lg shadow-indigo-400 animate-pulse" />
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
                        {formatLrcTime(line.time)}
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
                Synchronized line timestamps are not available for this track. Showing plain lyrics.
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
                {lyricsError ? 'Lyrics currently unavailable' : 'No synchronized lyrics found'}
              </p>
              <p className="text-xs text-zinc-500 mt-1 max-w-sm">
                {lyricsError
                  ? 'Could not connect to lyrics provider or server timed out. You can retry or search manually.'
                  : 'No matching entry found in LRCLIB for this song signature.'}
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
                  onClick={() => {
                    setShowSearch(true);
                    if (currentTrack) {
                      setSearchQuery(`${currentTrack.title} ${currentTrack.artist || ''}`.trim());
                    }
                  }}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold gradient-accent text-white shadow-lg shadow-indigo-500/25 cursor-pointer"
                >
                  <Search size={13} />
                  <span>Search LRCLIB Manually</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Floating "Resume Auto-Scroll" button when user scrolled away */}
        {userIsScrolling && lines.length > 0 && activeIndex !== -1 && (
          <div className="absolute bottom-16 left-1/2 -translate-x-1/2 z-20 animate-in fade-in zoom-in-95 duration-150">
            <button
              onClick={resumeAutoScroll}
              className="flex items-center gap-2 px-4 py-2 rounded-full bg-indigo-600 text-white text-xs font-semibold shadow-xl shadow-indigo-600/40 hover:bg-indigo-500 transition-all cursor-pointer"
            >
              <ArrowDownCircle size={15} />
              <span>Resume Auto-Scroll</span>
            </button>
          </div>
        )}

        {/* Footer info & LRCLIB Attribution */}
        <div className="p-3.5 px-5 border-t border-white/5 bg-white/[0.02] flex items-center justify-between text-[11px] text-zinc-500">
          <span>Click any lyric line to jump audio timeline</span>
          <a
            href="https://lrclib.net"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1 text-indigo-400 hover:text-indigo-300 transition-colors"
          >
            Powered by LRCLIB Open-Source API
            <ExternalLink size={10} />
          </a>
        </div>
      </div>
    </div>
  );
}

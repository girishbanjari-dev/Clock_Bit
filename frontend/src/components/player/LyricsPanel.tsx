/** Lyrics that follow the song, with a search for better ones and a timing correction. */

import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDownCircle, Mic2, Minus, Music, Plus, RotateCw, Search } from 'lucide-react';
import { lyricsSyncEngine, type LyricsSyncState } from '../../audio/LyricsSyncEngine';
import { errorMessage, saveCustomLyrics, searchLyrics } from '../../services/api';
import { usePlayerStore } from '../../stores/usePlayerStore';
import { useUIStore } from '../../stores/useUIStore';
import type { LyricsMatch, Track } from '../../types';
import { formatTime } from '../../utils/format';
import { Button } from '../common/Button';
import { EmptyState } from '../common/EmptyState';
import { IconButton } from '../common/IconButton';
import { LoadingSpinner } from '../common/LoadingSpinner';
import { TEXT_INPUT } from '../common/styles';

/** Scrolling by hand pauses following for this long. */
const HANDS_OFF_MS = 5000;
const TIMING_STEP_MS = 250;

/** Who to credit. Lyrics picked from a search come from LRCLIB too. */
const PROVIDERS: Record<string, { name: string; url: string } | undefined> = {
  lrclib: { name: 'LRCLIB', url: 'https://lrclib.net' },
  user_override: { name: 'LRCLIB', url: 'https://lrclib.net' },
  lrcmux: { name: 'lrcmux', url: 'https://lrcmux.dev' },
};

function LyricsSearch({ track, onDone }: { track: Track; onDone: () => void }) {
  const addNotification = useUIStore((s) => s.addNotification);
  const [query, setQuery] = useState(`${track.title} ${track.artist || ''}`.trim());
  const [results, setResults] = useState<LyricsMatch[] | null>(null);
  const [searching, setSearching] = useState(false);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setSearching(true);
    try {
      setResults(await searchLyrics(query.trim()));
    } catch (err) {
      addNotification({ type: 'error', message: errorMessage(err) });
    } finally {
      setSearching(false);
    }
  };

  const handleSelect = async (match: LyricsMatch) => {
    try {
      const saved = await saveCustomLyrics({
        track_id: track.id,
        plain_lyrics: match.plainLyrics ?? undefined,
        synced_lyrics: match.syncedLyrics ?? undefined,
        instrumental: match.instrumental,
      });
      // The next song may have started in the meantime
      const player = usePlayerStore.getState();
      if (player.currentTrack?.id === track.id) player.setCurrentLyrics(saved);
      addNotification({ type: 'success', message: `Using lyrics from "${match.trackName}".` });
      onDone();
    } catch (err) {
      addNotification({ type: 'error', message: errorMessage(err) });
    }
  };

  return (
    <div className="glass mb-3 p-4 rounded-3xl">
      <form onSubmit={(e) => void handleSearch(e)} className="flex items-center gap-2">
        <input
          autoFocus
          aria-label="Search for lyrics"
          placeholder="Song and artist"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className={TEXT_INPUT}
        />
        <Button type="submit" disabled={searching}>
          {searching ? 'Searching' : 'Search'}
        </Button>
      </form>
      {results?.length === 0 && <p className="pt-4 pb-1 text-center text-sm text-zinc-300">No lyrics found</p>}
      {results && results.length > 0 && (
        <ul className="mt-3 -mx-2 max-h-52 overflow-y-auto">
          {results.map((match) => (
            <li key={match.id}>
              <button
                type="button"
                onClick={() => void handleSelect(match)}
                className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-left hover:bg-white/10"
              >
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-medium truncate">{match.trackName}</span>
                  <span className="block text-xs text-zinc-300 truncate">
                    {match.artistName}
                    {match.duration ? ` · ${formatTime(match.duration)}` : ''}
                  </span>
                </span>
                <span className="text-xs text-zinc-300">{match.syncedLyrics ? 'Timed' : 'Not timed'}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function TimedLyrics() {
  const lines = usePlayerStore((s) => s.currentLyrics?.lines ?? null);
  const seek = usePlayerStore((s) => s.seek);
  const [{ activeLineIndex, activeWordIndex }, setSyncState] = useState<LyricsSyncState>(() =>
    lyricsSyncEngine.getCurrentState()
  );
  useEffect(() => lyricsSyncEngine.subscribe(setSyncState), []);

  const activeRef = useRef<HTMLButtonElement>(null);
  const timer = useRef(0);
  const [browsing, setBrowsing] = useState(false);

  useEffect(() => {
    if (!browsing) activeRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [activeLineIndex, browsing, lines]);
  useEffect(() => () => clearTimeout(timer.current), []);

  // Wheel and touch only: following the song fires scroll events of its own
  const handleBrowse = () => {
    setBrowsing(true);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setBrowsing(false), HANDS_OFF_MS);
  };

  return (
    <div className="relative flex-1 min-h-0">
      <div
        onWheel={handleBrowse}
        onTouchMove={handleBrowse}
        className="lyrics-fade h-full overflow-y-auto py-[30vh] pr-2"
      >
        {lines?.map((line, i) => {
          const active = i === activeLineIndex;
          return (
            <button
              key={`${line.time}-${i}`}
              ref={active ? activeRef : undefined}
              type="button"
              aria-current={active || undefined}
              onClick={() => {
                setBrowsing(false);
                seek(line.time);
              }}
              className={`block w-full px-3 py-2 rounded-2xl text-left text-2xl md:text-[2rem] font-bold leading-tight origin-left transition duration-300 hover:bg-white/[0.07] ${
                active ? 'text-white' : `text-white/40 scale-[0.96] hover:text-white/70 ${browsing ? '' : 'blur-[1px] hover:blur-none'}`
              }`}
            >
              {active && line.words?.length
                ? line.words.map((word, w) => (
                    <span
                      key={`${word.time}-${w}`}
                      className={`transition-colors duration-150 ${w <= activeWordIndex ? '' : 'text-white/45'}`}
                    >
                      {word.text}{' '}
                    </span>
                  ))
                : line.text || '♪'}
            </button>
          );
        })}
      </div>
      {browsing && activeLineIndex !== -1 && (
        <Button
          size="sm"
          onClick={() => setBrowsing(false)}
          className="fade-in absolute! bottom-4 left-1/2 -translate-x-1/2 backdrop-blur-md"
        >
          <ArrowDownCircle size={15} />
          Follow the song
        </Button>
      )}
    </div>
  );
}

function Timing() {
  const [offset, setOffset] = useState(() => lyricsSyncEngine.getCurrentState().offsetMs);
  useEffect(() => lyricsSyncEngine.subscribe((state) => setOffset(state.offsetMs)), []);

  return (
    <div role="group" aria-label="Lyrics timing" className="flex items-center text-xs text-zinc-300 tabular-nums">
      <IconButton
        label="Show lyrics later"
        onClick={() => lyricsSyncEngine.adjustOffset(-TIMING_STEP_MS)}
        className="w-8 h-8"
      >
        <Minus size={14} />
      </IconButton>
      <button
        type="button"
        onClick={() => lyricsSyncEngine.resetOffset()}
        title="Reset the timing"
        className="min-w-14 px-1 py-1 rounded-lg hover:text-white"
      >
        {offset > 0 ? '+' : ''}
        {(offset / 1000).toFixed(2)}s
      </button>
      <IconButton
        label="Show lyrics earlier"
        onClick={() => lyricsSyncEngine.adjustOffset(TIMING_STEP_MS)}
        className="w-8 h-8"
      >
        <Plus size={14} />
      </IconButton>
    </div>
  );
}

export function LyricsPanel() {
  const track = usePlayerStore((s) => s.currentTrack);
  const lyrics = usePlayerStore((s) => s.currentLyrics);
  const loading = usePlayerStore((s) => s.loadingLyrics);
  const failed = usePlayerStore((s) => s.lyricsError);
  const fetchLyrics = usePlayerStore((s) => s.fetchCurrentTrackLyrics);
  // The song being searched for, so the search closes when the next one starts
  const [searchFor, setSearchFor] = useState<number | null>(null);
  const closeSearch = useCallback(() => setSearchFor(null), []);

  if (!track) {
    return (
      <EmptyState icon={Mic2} title="Nothing playing">
        Play a song and its lyrics will follow along here.
      </EmptyState>
    );
  }

  const searching = searchFor === track.id;
  const provider = lyrics && PROVIDERS[lyrics.source];
  const timed = !loading && !lyrics?.instrumental && (lyrics?.lines?.length ?? 0) > 0;
  const plain = !loading && !lyrics?.instrumental && !timed && lyrics?.plain_lyrics;

  return (
    <section aria-label="Lyrics" className="flex flex-col h-full min-h-0">
      {searching && <LyricsSearch key={track.id} track={track} onDone={closeSearch} />}

      {timed ? (
        <TimedLyrics key={track.id} />
      ) : (
        <div className="flex-1 min-h-0 overflow-y-auto">
          {loading ? (
            <div className="py-24">
              <LoadingSpinner />
            </div>
          ) : lyrics?.instrumental ? (
            <EmptyState icon={Music} title="Instrumental">
              Nobody sings in this one.
            </EmptyState>
          ) : plain ? (
            <div className="px-3 py-6">
              <p className="mb-5 text-sm text-zinc-300">These lyrics are not timed, so they don't follow the song.</p>
              <p className="whitespace-pre-line text-xl font-semibold leading-relaxed">{plain}</p>
            </div>
          ) : (
            <EmptyState
              icon={Mic2}
              title={failed ? 'Lyrics are unavailable right now' : 'No lyrics found'}
              action={
                <>
                  <Button size="sm" variant="secondary" onClick={() => void fetchLyrics(true)}>
                    <RotateCw size={14} />
                    Try again
                  </Button>
                  <Button size="sm" onClick={() => setSearchFor(track.id)}>
                    <Search size={14} />
                    Search for lyrics
                  </Button>
                </>
              }
            >
              {failed
                ? 'The lyrics service could not be reached. Check your connection and try again.'
                : 'Try searching with different words.'}
            </EmptyState>
          )}
        </div>
      )}

      <footer className="shrink-0 flex items-center gap-1 pt-2">
        <IconButton
          label="Search for other lyrics"
          active={searching}
          onClick={() => setSearchFor(searching ? null : track.id)}
        >
          <Search size={16} />
        </IconButton>
        <IconButton label="Reload lyrics" onClick={() => void fetchLyrics(true)}>
          <RotateCw size={16} className={loading ? 'animate-spin' : ''} />
        </IconButton>
        {timed && <Timing />}
        {provider && <a
          href={provider.url}
          target="_blank"
          rel="noopener noreferrer"
          className="ml-auto text-xs text-zinc-400 hover:text-white"
        >
          Lyrics from {provider.name}
        </a>}
      </footer>
    </section>
  );
}

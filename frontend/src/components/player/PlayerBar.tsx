import { useEffect } from 'react';
import { ListMusic, MessageSquareQuote } from 'lucide-react';
import { lyricsSyncEngine } from '../../audio/LyricsSyncEngine';
import { useLiquidGlass } from '../../hooks/useLiquidGlass';
import { selectDecks, usePlayerStore } from '../../stores/usePlayerStore';
import { useUIStore } from '../../stores/useUIStore';
import { IconButton } from '../common/IconButton';
import { TrackArt } from '../common/TrackArt';
import { CompactLyrics } from './CompactLyrics';
import { ModeControl } from './ModeControl';
import { PlaybackControls } from './PlaybackControls';
import { Progress } from './Progress';
import { ShuffleControl } from './ShuffleControl';
import { VolumeControl } from './VolumeControl';

/** The song that is playing, in a pane of its own inside the player. */
function CurrentSong() {
  const track = usePlayerStore((s) => s.currentTrack);
  const isCrossfading = usePlayerStore((s) => s.isCrossfading);
  const mixingInto = usePlayerStore((s) => (s.isCrossfading ? selectDecks(s).incoming.track?.title : null));
  const mixProgress = usePlayerStore((s) =>
    s.isCrossfading ? (s.activeDeckId === 'A' ? s.crossfadePosition + 1 : 1 - s.crossfadePosition) / 2 : 0
  );
  const setLyricsOpen = useUIStore((s) => s.setLyricsOpen);
  const lyrics = usePlayerStore((s) => s.currentLyrics);

  // This component is always on the page, so it feeds the lyrics to everything that shows them
  useEffect(() => {
    lyricsSyncEngine.setLines(lyrics?.lines ?? []);
  }, [lyrics]);

  return (
    <div className="relative flex items-center gap-3 min-w-0 h-[3.75rem] pl-1.5 pr-3 rounded-2xl bg-white/[0.11] overflow-hidden">
      {isCrossfading && (
        <span
          aria-hidden
          className="absolute inset-y-0 left-0 bg-indigo-400/20"
          style={{ width: `${mixProgress * 100}%` }}
        />
      )}
      <button
        type="button"
        disabled={!track}
        onClick={() => setLyricsOpen(true)}
        aria-label="Open the full player"
        title={track ? 'Open the full player' : undefined}
        className="relative shrink-0 rounded-xl transition-transform hover:scale-[1.04] disabled:hover:scale-100"
      >
        <TrackArt key={track?.id} track={track} className="cover-in w-12 h-12 rounded-xl" />
      </button>
      <div className="relative flex-1 min-w-0 text-center">
        <p className="text-sm font-semibold leading-tight truncate">{track?.title ?? 'Not playing'}</p>
        {mixingInto ? (
          <p className="text-xs leading-snug text-indigo-200 truncate">Mixing into {mixingInto}</p>
        ) : (
          <CompactLyrics fallback={track ? track.artist || 'Unknown Artist' : 'Press play to start your library'} />
        )}
        <Progress className="mt-0.5 h-3.5" />
      </div>
    </div>
  );
}

export function PlayerBar() {
  const upcomingCount = usePlayerStore((s) => Math.max(0, s.queue.length - s.queueIndex - 1));
  const { queueOpen, toggleQueue, lyricsOpen, toggleLyrics } = useUIStore();
  const glass = useLiquidGlass<HTMLDivElement>();

  return (
    <section
      aria-label="Player"
      className="relative isolate p-2 sm:px-4 grid gap-x-4 gap-y-1 items-center md:grid-cols-[auto_minmax(0,1fr)_auto]"
    >
      {/* A layer of its own: glass around the menus would keep them from blurring the page */}
      <div ref={glass} aria-hidden className="liquid absolute inset-0 -z-10 rounded-[1.75rem]" />
      <div className="order-2 md:order-1 flex items-center justify-between gap-1">
        <ShuffleControl />
        <PlaybackControls />
        {/* On phones these share the row of the playback controls */}
        <span className="flex md:hidden">
          <ModeControl />
          <IconButton label="Queue" active={queueOpen} onClick={toggleQueue}>
            <ListMusic size={18} />
          </IconButton>
        </span>
      </div>

      <div className="order-1 md:order-2 min-w-0 w-full max-w-2xl mx-auto">
        <CurrentSong />
      </div>

      <div className="order-3 hidden md:flex items-center justify-end gap-0.5">
        <VolumeControl className="hidden lg:flex" />
        <ModeControl />
        <IconButton label="Lyrics" active={lyricsOpen} onClick={toggleLyrics}>
          <MessageSquareQuote size={18} />
        </IconButton>
        <IconButton label="Queue" active={queueOpen} onClick={toggleQueue}>
          <ListMusic size={18} />
          {upcomingCount > 0 && (
            <span className="glass-tint absolute -top-0.5 -right-0.5 min-w-4 h-4 px-1 rounded-full text-[10px] font-semibold leading-4 text-white text-center">
              {upcomingCount > 99 ? '99+' : upcomingCount}
            </span>
          )}
        </IconButton>
      </div>
    </section>
  );
}

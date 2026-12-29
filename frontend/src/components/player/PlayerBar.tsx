import { ListMusic, Mic2 } from 'lucide-react';
import { selectDecks, usePlayerStore } from '../../stores/usePlayerStore';
import { useUIStore } from '../../stores/useUIStore';
import { IconButton } from '../common/IconButton';
import { SegmentedControl } from '../common/SegmentedControl';
import { TrackArt } from '../common/TrackArt';
import { TrackBadges } from '../common/TrackBadges';
import { CompactLyrics } from './CompactLyrics';
import { PLAYER_MODES } from './modes';
import { PlaybackControls } from './PlaybackControls';
import { VolumeControl } from './VolumeControl';
import { WaveformView } from './WaveformView';

export function PlayerBar() {
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const mode = usePlayerStore((s) => s.mode);
  const setMode = usePlayerStore((s) => s.setMode);
  const upcomingCount = usePlayerStore((s) => Math.max(0, s.queue.length - s.queueIndex - 1));
  const mixingInto = usePlayerStore((s) => (s.isCrossfading ? selectDecks(s).incoming.track?.title : null));
  const { queueOpen, toggleQueue, lyricsOpen, toggleLyrics } = useUIStore();

  return (
    <section
      aria-label="Player"
      className="shrink-0 bg-[#101018] border-t border-white/[0.06] px-4 py-3 grid gap-x-3 md:gap-x-6 gap-y-2 items-center grid-cols-[minmax(0,1fr)_auto_auto] md:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)_minmax(0,1fr)]"
    >
      <div className="flex items-center gap-3 min-w-0">
        <TrackArt track={currentTrack} playing={isPlaying} className="w-12 h-12" />
        {currentTrack ? (
          <div className="min-w-0">
            <p className="text-sm font-medium truncate">{currentTrack.title}</p>
            <p className="text-xs text-zinc-400 truncate">{currentTrack.artist || 'Unknown Artist'}</p>
            <div className="mt-1 h-6 hidden md:flex items-center">
              {mixingInto ? (
                <span className="text-xs text-cyan-300 truncate">Mixing into {mixingInto}</span>
              ) : (
                <TrackBadges bpm={currentTrack.bpm} musicalKey={currentTrack.musicalKey} />
              )}
            </div>
          </div>
        ) : (
          <p className="text-sm text-zinc-500 truncate">Press play to start your library</p>
        )}
      </div>

      {/* On phones the controls sit beside the title, with the waveform on the next row */}
      <div className="contents md:flex md:flex-col md:items-center md:gap-1 md:min-w-0">
        <CompactLyrics />
        <div className="col-span-2">
          <PlaybackControls />
        </div>
        <div className="col-span-2 min-w-0 w-full max-w-2xl">
          <WaveformView />
        </div>
      </div>

      <div className="flex items-center justify-end gap-1">
        <VolumeControl />
        <IconButton label="Lyrics" active={lyricsOpen} onClick={toggleLyrics}>
          <Mic2 size={18} />
        </IconButton>
        <IconButton label="Queue" active={queueOpen} onClick={toggleQueue}>
          <ListMusic size={18} />
          {upcomingCount > 0 && (
            <span className="absolute top-0 right-0 min-w-4 h-4 px-1 rounded-full bg-indigo-500 text-[10px] font-semibold leading-4 text-white text-center">
              {upcomingCount > 99 ? '99+' : upcomingCount}
            </span>
          )}
        </IconButton>
        <div className="hidden xl:block ml-2">
          <SegmentedControl label="Playback mode" options={PLAYER_MODES} value={mode} onChange={setMode} />
        </div>
      </div>
    </section>
  );
}

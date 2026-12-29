import { Pause, Play, SkipBack, SkipForward } from 'lucide-react';
import { usePlayerStore } from '../../stores/usePlayerStore';
import { IconButton } from '../common/IconButton';
import { ShuffleControl } from './ShuffleControl';

export function PlaybackControls() {
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const isCrossfading = usePlayerStore((s) => s.isCrossfading);
  const hasTrack = usePlayerStore((s) => s.currentTrack !== null);
  const togglePlay = usePlayerStore((s) => s.togglePlay);
  const next = usePlayerStore((s) => s.next);
  const prev = usePlayerStore((s) => s.prev);

  return (
    <div className="flex items-center gap-1 sm:gap-2">
      <ShuffleControl />
      <IconButton label="Previous" disabled={!hasTrack} onClick={() => void prev()}>
        <SkipBack size={18} fill="currentColor" />
      </IconButton>
      <button
        type="button"
        onClick={() => void togglePlay()}
        aria-label={isPlaying ? 'Pause' : 'Play'}
        title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
        className="w-10 h-10 shrink-0 rounded-full bg-white text-[#0a0a0f] flex items-center justify-center hover:scale-105 transition-transform"
      >
        {isPlaying ? (
          <Pause size={18} fill="currentColor" />
        ) : (
          <Play size={18} fill="currentColor" className="ml-0.5" />
        )}
      </button>
      <IconButton
        label={isCrossfading ? 'Finish the mix now' : 'Next'}
        disabled={!hasTrack}
        onClick={() => void next()}
      >
        <SkipForward size={18} fill="currentColor" />
      </IconButton>
    </div>
  );
}

import { FastForward, Pause, Play, Rewind } from 'lucide-react';
import { usePlayerStore } from '../../stores/usePlayerStore';
import { IconButton } from '../common/IconButton';

export function PlaybackControls({ large = false }: { large?: boolean }) {
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const isCrossfading = usePlayerStore((s) => s.isCrossfading);
  const hasTrack = usePlayerStore((s) => s.currentTrack !== null);
  const { togglePlay, next, prev } = usePlayerStore.getState();
  const [side, middle, box] = large ? [30, 40, 'w-16 h-16'] : [21, 25, 'w-10 h-10'];

  return (
    <div className={`flex items-center ${large ? 'gap-6' : 'gap-0.5'}`}>
      <IconButton label="Previous" disabled={!hasTrack} onClick={() => void prev()} className={large ? 'w-14 h-14' : ''}>
        <Rewind size={side} fill="currentColor" className="text-white" />
      </IconButton>
      <IconButton
        label={isPlaying ? 'Pause' : 'Play'}
        title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
        onClick={() => void togglePlay()}
        className={box}
      >
        {isPlaying ? (
          <Pause size={middle} fill="currentColor" strokeWidth={0.5} className="text-white" />
        ) : (
          <Play size={middle} fill="currentColor" strokeWidth={1} className="ml-0.5 text-white" />
        )}
      </IconButton>
      <IconButton
        label={isCrossfading ? 'Finish the mix now' : 'Next'}
        disabled={!hasTrack}
        onClick={() => void next()}
        className={large ? 'w-14 h-14' : ''}
      >
        <FastForward size={side} fill="currentColor" className="text-white" />
      </IconButton>
    </div>
  );
}

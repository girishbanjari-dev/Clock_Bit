import { SkipBack, Play, Pause, SkipForward } from 'lucide-react';
import { usePlayerStore } from '../../stores/usePlayerStore';
import { ShuffleControl } from './ShuffleControl';

export function PlaybackControls() {
  const { isPlaying, togglePlay, next, prev } = usePlayerStore();

  return (
    <div className="flex items-center gap-3">
      {/* 4-Mode Shuffle Control: Off, Normal, Smart, AI DJ */}
      <ShuffleControl />

      <button
        onClick={() => void prev()}
        className="text-zinc-400 hover:text-white transition-colors cursor-pointer p-1"
        title="Previous track"
      >
        <SkipBack size={18} />
      </button>

      <button
        onClick={() => void togglePlay()}
        className="w-9 h-9 rounded-full gradient-accent flex items-center justify-center text-white hover:opacity-90 transition-opacity cursor-pointer shadow-lg shadow-indigo-500/30"
        title={isPlaying ? 'Pause' : 'Play'}
      >
        {isPlaying ? <Pause size={16} /> : <Play size={16} className="ml-0.5" />}
      </button>

      <button
        onClick={() => void next()}
        className="text-zinc-400 hover:text-white transition-colors cursor-pointer p-1"
        title="Next track"
      >
        <SkipForward size={18} />
      </button>
    </div>
  );
}

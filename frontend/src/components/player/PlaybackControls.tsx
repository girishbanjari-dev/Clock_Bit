import { SkipBack, Play, Pause, SkipForward } from 'lucide-react';
import { usePlayerStore } from '../../stores/usePlayerStore';

export function PlaybackControls() {
  const { isPlaying, togglePlay, next, prev } = usePlayerStore();

  return (
    <div className="flex items-center gap-3">
      <button
        onClick={prev}
        className="text-zinc-400 hover:text-white transition-colors cursor-pointer"
      >
        <SkipBack size={18} />
      </button>

      <button
        onClick={togglePlay}
        className="w-9 h-9 rounded-full gradient-accent flex items-center justify-center text-white hover:opacity-90 transition-opacity cursor-pointer shadow-lg shadow-indigo-500/30"
      >
        {isPlaying ? <Pause size={16} /> : <Play size={16} className="ml-0.5" />}
      </button>

      <button
        onClick={next}
        className="text-zinc-400 hover:text-white transition-colors cursor-pointer"
      >
        <SkipForward size={18} />
      </button>
    </div>
  );
}

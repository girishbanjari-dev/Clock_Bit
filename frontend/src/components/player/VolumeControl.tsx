import { Volume2, VolumeX } from 'lucide-react';
import { usePlayerStore } from '../../stores/usePlayerStore';
import { useState } from 'react';

export function VolumeControl() {
  const { volume, setVolume } = usePlayerStore();
  const [prevVolume, setPrevVolume] = useState(0.75);

  const toggleMute = () => {
    if (volume > 0) {
      setPrevVolume(volume);
      setVolume(0);
    } else {
      setVolume(prevVolume);
    }
  };

  return (
    <div className="flex items-center gap-2">
      <button onClick={toggleMute} className="text-zinc-400 hover:text-white transition-colors cursor-pointer">
        {volume === 0 ? <VolumeX size={18} /> : <Volume2 size={18} />}
      </button>
      <input
        type="range"
        min={0}
        max={1}
        step={0.01}
        value={volume}
        onChange={(e) => setVolume(Number(e.target.value))}
        className="w-24 h-1 accent-indigo-500 bg-white/10 rounded-full appearance-none cursor-pointer [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-indigo-500"
      />
    </div>
  );
}

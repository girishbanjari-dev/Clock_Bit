import { useState } from 'react';
import { Volume1, Volume2, VolumeX } from 'lucide-react';
import { usePlayerStore } from '../../stores/usePlayerStore';
import { IconButton } from '../common/IconButton';
import { Slider } from '../common/Slider';

export function VolumeControl({ className = '' }: { className?: string }) {
  const volume = usePlayerStore((s) => s.volume);
  const setVolume = usePlayerStore((s) => s.setVolume);
  const [volumeBeforeMute, setVolumeBeforeMute] = useState(0.75);

  const toggleMute = () => {
    if (volume > 0) setVolumeBeforeMute(volume);
    setVolume(volume > 0 ? 0 : volumeBeforeMute);
  };

  const Icon = volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2;

  return (
    <div className={`flex items-center gap-1 ${className}`}>
      <IconButton label={volume === 0 ? 'Unmute' : 'Mute'} onClick={toggleMute}>
        <Icon size={18} />
      </IconButton>
      <Slider label="Volume" min={0} max={1} step={0.01} value={volume} onChange={setVolume} className="w-24" />
    </div>
  );
}

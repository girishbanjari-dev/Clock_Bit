import { Shuffle } from 'lucide-react';
import { usePlayerStore } from '../../stores/usePlayerStore';
import type { ShuffleMode } from '../../types';
import { Popover, PopoverOption } from '../common/Popover';
import { SegmentedControl } from '../common/SegmentedControl';

const SHUFFLE_MODES: { value: ShuffleMode; label: string; desc: string }[] = [
  { value: 'off', label: 'Off', desc: 'Play the queue in order' },
  { value: 'normal', label: 'Shuffle', desc: 'Random order, no repeats' },
  { value: 'smart', label: 'Smart Shuffle', desc: 'Order songs by tempo, key and energy' },
  { value: 'ai-dj', label: 'AI DJ', desc: 'Smart order that never runs out of songs' },
];

const DIVERSITY = [
  { value: 'similarity', label: 'Similar' },
  { value: 'balanced', label: 'Balanced' },
  { value: 'variety', label: 'Varied' },
] as const;

const ENERGY = [
  { value: 'smooth', label: 'Smooth' },
  { value: 'balanced', label: 'Balanced' },
  { value: 'energetic', label: 'Energetic' },
] as const;

export function ShuffleControl() {
  const shuffleMode = usePlayerStore((s) => s.shuffleMode);
  const setShuffleMode = usePlayerStore((s) => s.setShuffleMode);
  const shuffleSettings = usePlayerStore((s) => s.shuffleSettings);
  const updateShuffleSettings = usePlayerStore((s) => s.updateShuffleSettings);

  const current = SHUFFLE_MODES.find((m) => m.value === shuffleMode) ?? SHUFFLE_MODES[0];
  const usesMatching = shuffleMode === 'smart' || shuffleMode === 'ai-dj';

  return (
    <Popover
      label={`Shuffle: ${current.label}`}
      active={shuffleMode !== 'off'}
      place="right-0 sm:right-auto sm:left-0"
      icon={
        <>
          <Shuffle size={18} />
          {usesMatching && <span className="absolute bottom-1 w-1 h-1 rounded-full bg-indigo-200" />}
        </>
      }
    >
      {SHUFFLE_MODES.map(({ value, label, desc }) => (
        <PopoverOption
          key={value}
          title={label}
          desc={desc}
          selected={shuffleMode === value}
          onSelect={() => void setShuffleMode(value)}
        />
      ))}

      {usesMatching && (
        <div className="mt-2 pt-3 px-2 pb-2 border-t border-white/10 space-y-3">
          <div>
            <p className="mb-1.5 text-xs text-zinc-300">Song variety</p>
            <SegmentedControl
              label="Song variety"
              options={DIVERSITY}
              value={shuffleSettings.diversity_level}
              onChange={(diversity_level) => updateShuffleSettings({ diversity_level })}
              className="w-full"
            />
          </div>
          <div>
            <p className="mb-1.5 text-xs text-zinc-300">Energy</p>
            <SegmentedControl
              label="Energy"
              options={ENERGY}
              value={shuffleSettings.energy_preference}
              onChange={(energy_preference) => updateShuffleSettings({ energy_preference })}
              className="w-full"
            />
          </div>
          <p className="text-xs text-zinc-400">Used the next time songs are shuffled.</p>
        </div>
      )}
    </Popover>
  );
}

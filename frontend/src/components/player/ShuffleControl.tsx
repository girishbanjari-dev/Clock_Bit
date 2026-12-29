import { useEffect, useRef, useState } from 'react';
import { Check, Shuffle } from 'lucide-react';
import { usePlayerStore } from '../../stores/usePlayerStore';
import type { ShuffleMode } from '../../types';
import { IconButton } from '../common/IconButton';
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

  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const current = SHUFFLE_MODES.find((m) => m.value === shuffleMode) ?? SHUFFLE_MODES[0];
  const usesMatching = shuffleMode === 'smart' || shuffleMode === 'ai-dj';

  return (
    <div ref={rootRef} className="relative">
      <IconButton
        label={`Shuffle: ${current.label}`}
        active={shuffleMode !== 'off'}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <Shuffle size={18} />
        {usesMatching && <span className="absolute bottom-1 w-1 h-1 rounded-full bg-indigo-300" />}
      </IconButton>

      {open && (
        <div className="rise-in absolute bottom-full right-0 md:right-auto md:left-1/2 md:-translate-x-1/2 mb-3 w-72 rounded-2xl border border-white/10 bg-[#1b1b28] p-2 shadow-2xl shadow-black/60 z-50">
          {SHUFFLE_MODES.map((m) => (
            <button
              key={m.value}
              type="button"
              aria-pressed={shuffleMode === m.value}
              onClick={() => void setShuffleMode(m.value)}
              className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-left hover:bg-white/[0.06]"
            >
              <span className="flex-1">
                <span
                  className={`block text-sm font-medium ${
                    shuffleMode === m.value ? 'text-indigo-300' : 'text-zinc-100'
                  }`}
                >
                  {m.label}
                </span>
                <span className="block text-xs text-zinc-500">{m.desc}</span>
              </span>
              {shuffleMode === m.value && <Check size={16} className="text-indigo-300 shrink-0" />}
            </button>
          ))}

          {usesMatching && (
            <div className="mt-2 pt-3 px-2 pb-2 border-t border-white/[0.08] space-y-3">
              <div>
                <p className="mb-1.5 text-xs text-zinc-400">Song variety</p>
                <SegmentedControl
                  label="Song variety"
                  options={DIVERSITY}
                  value={shuffleSettings.diversity_level}
                  onChange={(diversity_level) => updateShuffleSettings({ diversity_level })}
                  className="w-full"
                />
              </div>
              <div>
                <p className="mb-1.5 text-xs text-zinc-400">Energy</p>
                <SegmentedControl
                  label="Energy"
                  options={ENERGY}
                  value={shuffleSettings.energy_preference}
                  onChange={(energy_preference) => updateShuffleSettings({ energy_preference })}
                  className="w-full"
                />
              </div>
              <p className="text-xs text-zinc-500">Used the next time songs are shuffled.</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

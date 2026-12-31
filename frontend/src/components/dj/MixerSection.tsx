/**
 * AutoMix AI — Mixer
 *
 * Crossfader, the automatic transition trigger, and its options.
 */

import { Disc3 } from 'lucide-react';
import { selectDecks, usePlayerStore } from '../../stores/usePlayerStore';
import { SegmentedControl } from '../common/SegmentedControl';
import { PLAYER_MODES } from '../player/modes';
import { DECK_ACCENTS } from './accents';

const DURATIONS = ['auto', '5', '8', '12', '16'].map((value) => ({
  value,
  label: value === 'auto' ? 'Auto' : `${value}s`,
}));

export function MixerSection() {
  const crossfadePosition = usePlayerStore((s) => s.crossfadePosition);
  const isCrossfading = usePlayerStore((s) => s.isCrossfading);
  const mode = usePlayerStore((s) => s.mode);
  const blendLength = usePlayerStore((s) => (s.autoDuration ? 'auto' : String(s.transitionDuration)));
  const plannedDuration = usePlayerStore((s) => s.transitionPlan?.duration ?? s.transitionDuration);
  const bassManagement = usePlayerStore((s) => s.bassManagement);
  const vocalProtection = usePlayerStore((s) => s.vocalProtection);
  const beatMatching = usePlayerStore((s) => s.beatMatching);
  const target = usePlayerStore((s) => selectDecks(s).incoming.id);
  const ready = usePlayerStore((s) => Boolean(s.deckA.track && s.deckB.track));
  const {
    setMode,
    setTransitionDuration,
    setBassManagement,
    setVocalProtection,
    setBeatMatching,
    setCrossfadePosition,
    startTransition,
  } = usePlayerStore.getState();

  const deckBPercent = Math.round(((crossfadePosition + 1) / 2) * 100);
  const options = [
    { label: 'Bass swap', on: bassManagement, set: setBassManagement },
    { label: 'Vocal guard', on: vocalProtection, set: setVocalProtection },
    { label: 'Beat match', on: beatMatching, set: setBeatMatching },
  ];

  return (
    <section aria-label="Mixer" className="glass rounded-3xl p-5">
      <SegmentedControl
        label="Playback mode"
        options={PLAYER_MODES}
        value={mode}
        onChange={setMode}
        className="w-full"
      />

      <button
        type="button"
        onClick={() => void startTransition()}
        disabled={isCrossfading || !ready}
        className="mt-5 w-full py-3.5 rounded-full glass-tint text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:brightness-110 disabled:opacity-50 disabled:cursor-not-allowed"
      >
        <Disc3 size={18} className={isCrossfading ? 'animate-spin' : ''} />
        {isCrossfading ? `Mixing into Deck ${target}` : `Mix into Deck ${target} (${Math.round(plannedDuration)}s)`}
      </button>

      <div className="mt-5">
        <p className="mb-2 text-xs text-zinc-400">Blend length</p>
        <SegmentedControl
          label="Blend length"
          options={DURATIONS}
          value={blendLength}
          onChange={(value) => setTransitionDuration(value === 'auto' ? 'auto' : Number(value))}
          className="w-full"
        />
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2">
        {options.map(({ label, on, set }) => (
          <button
            key={label}
            type="button"
            aria-pressed={on}
            onClick={() => set(!on)}
            className={`px-1 py-2 rounded-full text-xs font-medium transition-colors ${
              on
                ? 'glass-tint text-white'
                : 'bg-white/[0.08] text-zinc-300 hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="mt-7">
        <div className="flex items-center justify-between text-xs font-medium tabular-nums">
          <span className="font-semibold" style={{ color: DECK_ACCENTS.A }}>A {100 - deckBPercent}%</span>
          <span className="text-zinc-500">Crossfader</span>
          <span className="font-semibold" style={{ color: DECK_ACCENTS.B }}>B {deckBPercent}%</span>
        </div>

        <div className="relative mt-2 h-12 rounded-full bg-black/30 focus-within:ring-2 focus-within:ring-white/50">
          <div className="absolute inset-x-6 top-1/2 h-0.5 -translate-y-1/2 bg-white/15" />
          <div className="absolute left-1/2 inset-y-3 w-0.5 -translate-x-1/2 bg-white/25" />
          <div
            className="absolute inset-y-1 w-12 rounded-full bg-white shadow-lg shadow-black/40 flex items-center justify-center pointer-events-none"
            style={{ left: `calc(4px + (100% - 56px) * ${(crossfadePosition + 1) / 2})` }}
          >
            <div className="w-0.5 h-5 bg-zinc-500 rounded-full" />
          </div>
          <input
            type="range"
            aria-label="Crossfader"
            aria-valuetext={`${100 - deckBPercent}% Deck A, ${deckBPercent}% Deck B`}
            min={-1}
            max={1}
            step={0.01}
            value={crossfadePosition}
            disabled={isCrossfading}
            onChange={(e) => setCrossfadePosition(Number(e.target.value))}
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
          />
        </div>

        <div className="mt-2 flex justify-between text-xs text-zinc-500">
          {[
            { label: 'Deck A', pos: -1 },
            { label: 'Center', pos: 0 },
            { label: 'Deck B', pos: 1 },
          ].map(({ label, pos }) => (
            <button
              key={label}
              type="button"
              disabled={isCrossfading}
              onClick={() => setCrossfadePosition(pos)}
              className="px-1 py-1 hover:text-white disabled:opacity-40"
            >
              {label}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

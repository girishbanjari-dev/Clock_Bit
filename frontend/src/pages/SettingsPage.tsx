import { useId } from 'react';
import type React from 'react';
import { Check } from 'lucide-react';
import { PageHeader } from '../components/common/PageHeader';
import { SegmentedControl } from '../components/common/SegmentedControl';
import { Slider } from '../components/common/Slider';
import { MusicFoldersCard } from '../components/library/MusicFoldersCard';
import { PLAYER_MODES } from '../components/player/modes';
import { usePlayerStore } from '../stores/usePlayerStore';

const STYLES = [
  { value: 'smooth', label: 'Smooth' },
  { value: 'balanced', label: 'Balanced' },
  { value: 'energetic', label: 'Energetic' },
] as const;

const CURVES = [
  { value: 'equal-power', label: 'Equal power' },
  { value: 'linear', label: 'Linear' },
] as const;

const SHORTCUTS = [
  ['Space', 'Play or pause'],
  ['← →', 'Skip 5 seconds'],
  ['Shift + ← →', 'Previous or next song'],
  ['M', 'Mute'],
];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 px-4 text-sm font-semibold text-zinc-300">{title}</h2>
      <div className="glass rounded-3xl overflow-hidden divide-y divide-white/[0.08] *:px-5 *:py-4">{children}</div>
    </section>
  );
}

interface ToggleProps {
  title: string;
  desc: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

function Toggle({ title, desc, checked, onChange }: ToggleProps) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-6">
      <label htmlFor={id} className="cursor-pointer">
        <span className="block text-sm font-medium">{title}</span>
        <span className="block text-sm text-zinc-300">{desc}</span>
      </label>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative w-14 h-7 shrink-0 rounded-full transition-colors ${
          checked ? 'bg-indigo-500' : 'bg-white/20'
        }`}
      >
        <span
          className={`absolute top-0.5 left-0.5 w-8 h-6 rounded-full bg-white shadow transition-transform ${
            checked ? 'translate-x-5' : ''
          }`}
        />
      </button>
    </div>
  );
}

export function SettingsPage() {
  const mode = usePlayerStore((s) => s.mode);
  const mixingStyle = usePlayerStore((s) => s.mixingStyle);
  const crossfadeCurve = usePlayerStore((s) => s.crossfadeCurve);
  const autoDuration = usePlayerStore((s) => s.autoDuration);
  const transitionDuration = usePlayerStore((s) => s.transitionDuration);
  const bassManagement = usePlayerStore((s) => s.bassManagement);
  const vocalProtection = usePlayerStore((s) => s.vocalProtection);
  const beatMatching = usePlayerStore((s) => s.beatMatching);
  const evenLoudness = usePlayerStore((s) => s.evenLoudness);
  const player = usePlayerStore.getState();

  return (
    <div className="max-w-3xl space-y-7">
      <PageHeader title="Settings" subtitle="Changes are saved as you make them." />

      <Section title="Playback">
        <div role="radiogroup" aria-label="Playback mode" className="space-y-1 p-2!">
          {PLAYER_MODES.map(({ value, label, desc }) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={mode === value}
              onClick={() => player.setMode(value)}
              className={`w-full flex items-center gap-4 px-3.5 py-3 rounded-2xl text-left transition ${
                mode === value ? 'glass-clear' : 'hover:bg-white/[0.06]'
              }`}
            >
              <span className="flex-1">
                <span className="block text-sm font-medium">{label}</span>
                <span className="block text-sm text-zinc-300">{desc}</span>
              </span>
              {mode === value && <Check size={18} className="shrink-0 text-indigo-200" />}
            </button>
          ))}
        </div>
      </Section>

      <Section title="Your music">
        <MusicFoldersCard />
      </Section>

      <Section title="Transitions">
          <Toggle
            title="Automatic blend length"
            desc="Long blends for songs that fit well together, short ones for those that don't."
            checked={autoDuration}
            onChange={(on) => player.setTransitionDuration(on ? 'auto' : transitionDuration)}
          />
          {!autoDuration && (
            <div>
              <div className="mb-1 flex justify-between text-sm">
                <span className="font-medium">Blend length</span>
                <span className="text-zinc-400 tabular-nums">{transitionDuration} seconds</span>
              </div>
              <Slider
                label="Blend length in seconds"
                min={5}
                max={30}
                step={1}
                value={transitionDuration}
                onChange={player.setTransitionDuration}
                className="w-full"
              />
              <p className="mt-1 text-sm text-zinc-300">
                Adjusted slightly to land on a beat, and never more than a quarter of the song.
              </p>
            </div>
          )}
          <div className="flex flex-wrap gap-x-10 gap-y-5">
            <div>
              <p className="mb-2 text-sm font-medium">Style</p>
              <SegmentedControl
                label="Transition style"
                options={STYLES}
                value={mixingStyle}
                onChange={player.setMixingStyle}
              />
            </div>
            <div>
              <p className="mb-2 text-sm font-medium">Crossfade curve</p>
              <SegmentedControl
                label="Crossfade curve"
                options={CURVES}
                value={crossfadeCurve}
                onChange={player.setCrossfadeCurve}
              />
            </div>
          </div>
      </Section>

      <Section title="Mixing">
          <Toggle
            title="Even loudness"
            desc="Turns loud songs down, so none jumps out. Playback is a little quieter overall."
            checked={evenLoudness}
            onChange={player.setEvenLoudness}
          />
          <Toggle
            title="Bass swap"
            desc="Only one song's bass plays at a time, so blends stay clean."
            checked={bassManagement}
            onChange={player.setBassManagement}
          />
          <Toggle
            title="Vocal guard"
            desc="When two singers would overlap, turns one of them down."
            checked={vocalProtection}
            onChange={player.setVocalProtection}
          />
          <Toggle
            title="Beat matching"
            desc="Glides from one song's tempo to the next, with their beats lined up."
            checked={beatMatching}
            onChange={player.setBeatMatching}
          />
      </Section>

      <Section title="Keyboard shortcuts">
        <dl className="grid sm:grid-cols-2 gap-x-10 gap-y-3 text-sm">
          {SHORTCUTS.map(([keys, action]) => (
            <div key={keys} className="flex items-center justify-between gap-4">
              <dt className="text-zinc-400">{action}</dt>
              <dd>
                <kbd className="px-2 py-1 rounded-md bg-white/[0.08] text-xs text-zinc-200">{keys}</kbd>
              </dd>
            </div>
          ))}
        </dl>
      </Section>
    </div>
  );
}

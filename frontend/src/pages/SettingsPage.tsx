import { useId } from 'react';
import type React from 'react';
import { SegmentedControl } from '../components/common/SegmentedControl';
import { Slider } from '../components/common/Slider';
import { usePlayerStore } from '../stores/usePlayerStore';
import type { PlayerMode } from '../types';

const MODES: { id: PlayerMode; title: string; desc: string }[] = [
  { id: 'normal', title: 'Normal', desc: 'Songs play one after another, with no blending.' },
  { id: 'assisted', title: 'Assisted', desc: 'Suggests the next song and how to mix it, and waits for your approval.' },
  { id: 'smart-mix', title: 'AutoMix', desc: 'Matches tempo and beat, so each song flows into the next like a DJ set.' },
  { id: 'ai-dj', title: 'AI DJ', desc: 'Like AutoMix, and picks more songs when the queue runs out.' },
];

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
    <section className="glass rounded-2xl p-5 sm:p-6">
      <h2 className="mb-5 font-semibold">{title}</h2>
      {children}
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
        <span className="block text-sm text-zinc-500">{desc}</span>
      </label>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative w-11 h-6 shrink-0 rounded-full transition-colors ${
          checked ? 'bg-indigo-500' : 'bg-white/15'
        }`}
      >
        <span
          className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform ${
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
    <div className="max-w-3xl space-y-5">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
        <p className="mt-1 text-sm text-zinc-500">Changes are saved as you make them.</p>
      </div>

      <Section title="Playback">
        <div role="radiogroup" aria-label="Playback mode" className="space-y-2">
          {MODES.map(({ id, title, desc }) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={mode === id}
              onClick={() => player.setMode(id)}
              className={`w-full flex items-start gap-3 p-4 rounded-xl border text-left transition-colors ${
                mode === id ? 'bg-indigo-500/10 border-indigo-400/50' : 'border-white/[0.08] hover:bg-white/[0.04]'
              }`}
            >
              <span
                className={`mt-0.5 w-4 h-4 shrink-0 rounded-full border-2 ${
                  mode === id ? 'border-indigo-400 bg-indigo-400 shadow-[inset_0_0_0_2px_#15151f]' : 'border-zinc-600'
                }`}
              />
              <span>
                <span className="block text-sm font-medium">{title}</span>
                <span className="block text-sm text-zinc-500">{desc}</span>
              </span>
            </button>
          ))}
        </div>
      </Section>

      <Section title="Transitions">
        <div className="space-y-6">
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
              <p className="mt-1 text-sm text-zinc-500">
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
        </div>
      </Section>

      <Section title="Mixing">
        <div className="space-y-5">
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
        </div>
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

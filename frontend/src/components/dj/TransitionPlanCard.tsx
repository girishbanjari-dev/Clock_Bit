/**
 * AutoMix AI — Transition Plan
 *
 * How well the two loaded songs fit together, and how they will be mixed.
 */

import { ArrowRight, Headphones, Loader2, Square } from 'lucide-react';
import { selectDecks, usePlayerStore } from '../../stores/usePlayerStore';
import type { TransitionPlan } from '../../types';
import { formatTime, scoreTone, transitionLabel } from '../../utils/format';
import { Button } from '../common/Button';
import { SegmentedControl } from '../common/SegmentedControl';

const STYLES = [
  { value: 'smooth', label: 'Smooth' },
  { value: 'balanced', label: 'Balanced' },
  { value: 'energetic', label: 'Energetic' },
] as const;

const FACTORS: { key: keyof TransitionPlan['scores']; label: string }[] = [
  { key: 'bpm_score', label: 'Tempo' },
  { key: 'harmonic_score', label: 'Key' },
  { key: 'phrase_score', label: 'Phrasing' },
  { key: 'energy_score', label: 'Energy' },
  { key: 'vocal_score', label: 'Vocals' },
];

function PlanDetails({ plan }: { plan: TransitionPlan }) {
  const facts = [
    { label: 'Type', value: transitionLabel(plan.transition_type) },
    { label: 'Starts at', value: formatTime(plan.outgoing_start_cue) },
    { label: 'Length', value: plan.beats ? `${plan.beats} beats, ${Math.round(plan.duration)}s` : `${Math.round(plan.duration)}s` },
    { label: 'Key', value: `${plan.camelot_outgoing} → ${plan.camelot_incoming}` },
    {
      label: 'Tempo',
      value:
        plan.outgoing_bpm && plan.incoming_bpm
          ? `${Math.round(plan.outgoing_bpm)} → ${Math.round(plan.incoming_bpm)} BPM`
          : 'Not matched',
    },
  ];

  return (
    <>
      <div className="grid gap-6 lg:grid-cols-[auto_minmax(0,1fr)_auto] lg:items-center">
        <div
          className={`w-20 h-20 rounded-2xl border flex flex-col items-center justify-center ${scoreTone(plan.overall_score)}`}
        >
          <span className="text-3xl font-semibold leading-none tabular-nums">{Math.round(plan.overall_score)}</span>
          <span className="mt-1 text-xs capitalize">{plan.rating.toLowerCase()}</span>
        </div>

        <dl className="grid gap-x-6 gap-y-3 grid-cols-2 sm:grid-cols-5">
          {FACTORS.map(({ key, label }) => (
            <div key={key}>
              <dt className="flex justify-between text-xs text-zinc-400">
                {label}
                <span className="text-zinc-200 tabular-nums">{Math.round(plan.scores[key])}</span>
              </dt>
              <dd className="mt-1.5 h-1.5 rounded-full bg-white/10 overflow-hidden">
                <div className="h-full rounded-full bg-indigo-400" style={{ width: `${plan.scores[key]}%` }} />
              </dd>
            </div>
          ))}
        </dl>

        <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm">
          {facts.map(({ label, value }) => (
            <div key={label}>
              <dt className="text-xs text-zinc-500">{label}</dt>
              <dd className="font-medium tabular-nums whitespace-nowrap">{value}</dd>
            </div>
          ))}
        </dl>
      </div>

      <details className="mt-5 text-sm">
        <summary className="cursor-pointer text-zinc-400 hover:text-white w-fit">Why this plan</summary>
        <ul className="mt-3 space-y-2 text-zinc-400 max-w-3xl list-disc pl-5">
          {plan.recommendations.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
      </details>
    </>
  );
}

export function TransitionPlanCard() {
  const plan = usePlayerStore((s) => s.transitionPlan);
  const isPlanning = usePlayerStore((s) => s.isPlanning);
  const isPreviewing = usePlayerStore((s) => s.isPreviewing);
  const isCrossfading = usePlayerStore((s) => s.isCrossfading);
  const togglePreview = usePlayerStore((s) => s.togglePreview);
  const mixingStyle = usePlayerStore((s) => s.mixingStyle);
  const setMixingStyle = usePlayerStore((s) => s.setMixingStyle);
  const from = usePlayerStore((s) => selectDecks(s).outgoing.track);
  const to = usePlayerStore((s) => selectDecks(s).incoming.track);

  return (
    <section aria-label="Transition plan" className="glass rounded-3xl p-5 sm:p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-semibold">Next transition</h2>
          {from && to && (
            <p className="mt-0.5 flex items-center gap-2 text-sm text-zinc-400 min-w-0">
              <span className="truncate">{from.title}</span>
              <ArrowRight size={14} className="shrink-0" />
              <span className="truncate">{to.title}</span>
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            disabled={!plan || isCrossfading}
            aria-pressed={isPreviewing}
            onClick={() => void togglePreview()}
          >
            {isPreviewing ? <Square size={13} fill="currentColor" /> : <Headphones size={14} />}
            {isPreviewing ? 'Stop preview' : 'Preview mix'}
          </Button>
          <SegmentedControl label="Transition style" options={STYLES} value={mixingStyle} onChange={setMixingStyle} />
        </div>
      </div>

      {plan ? (
        <PlanDetails plan={plan} />
      ) : isPlanning ? (
        <p className="flex items-center gap-2 py-6 text-sm text-zinc-400">
          <Loader2 size={16} className="animate-spin" />
          Comparing the two songs
        </p>
      ) : (
        <p className="py-6 text-sm text-zinc-500">Load a different song on each deck to see how they fit together.</p>
      )}
    </section>
  );
}

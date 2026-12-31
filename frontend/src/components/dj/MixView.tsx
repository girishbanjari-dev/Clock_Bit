/**
 * AutoMix AI — Mix View
 *
 * Both songs one above the other, moving together, with the planned mix marked.
 * When the beats are matched, their lines meet.
 */

import { useEffect, useMemo } from 'react';
import { mixKey, selectDecks, usePlayerStore } from '../../stores/usePlayerStore';
import type { Marker } from '../../utils/drawWaveform';
import { formatTime, transitionLabel } from '../../utils/format';
import { DeckLane } from './DeckLane';
import { RateMix } from './RateMix';

function MixStatus() {
  const isCrossfading = usePlayerStore((s) => s.isCrossfading);
  const position = usePlayerStore((s) => s.crossfadePosition);
  const activeDeckId = usePlayerStore((s) => s.activeDeckId);
  const plan = usePlayerStore((s) => s.transitionPlan);
  const incoming = usePlayerStore((s) => selectDecks(s).incoming.track?.title);
  const mode = usePlayerStore((s) => s.mode);
  const approved = usePlayerStore((s) => s.approvedMix !== null && s.approvedMix === mixKey(s));
  const isPreviewing = usePlayerStore((s) => s.isPreviewing);
  const untilMix = usePlayerStore((s) =>
    s.transitionPlan ? Math.max(0, Math.round(s.transitionPlan.outgoing_start_cue - s.currentTime)) : null
  );

  if (isCrossfading) {
    const progress = activeDeckId === 'A' ? (position + 1) / 2 : (1 - position) / 2;
    return (
      <div role="status" className="flex-1 basis-72 min-w-0">
        <p className="text-sm font-medium truncate">Mixing into {incoming}</p>
        <div
          role="progressbar"
          aria-label="Mix progress"
          aria-valuenow={Math.round(progress * 100)}
          className="mt-2 h-1.5 rounded-full bg-white/10 overflow-hidden"
        >
          <div className="h-full bg-cyan-300" style={{ width: `${progress * 100}%` }} />
        </div>
      </div>
    );
  }

  let detail = 'Load a song on each deck to see how they line up.';
  if (isPreviewing) detail = 'Playing a preview of this mix. Your place in the song is kept.';
  else if (plan && mode === 'normal') detail = 'Normal mode plays songs one after another, without mixing.';
  else if (plan && mode === 'assisted' && !approved)
    detail = `Suggested: ${transitionLabel(plan.transition_type).toLowerCase()} into ${incoming}. Waiting for your approval.`;
  else if (plan && untilMix) detail = `${transitionLabel(plan.transition_type)} into ${incoming} in ${formatTime(untilMix)}`;
  else if (plan) detail = `${transitionLabel(plan.transition_type)} into ${incoming}`;
  return (
    <div className="flex-1 basis-72 min-w-0">
      <h2 className="font-semibold">Mix view</h2>
      <p className="text-sm text-zinc-400 sm:truncate tabular-nums">{detail}</p>
    </div>
  );
}

export function MixView() {
  const plan = usePlayerStore((s) => s.transitionPlan);
  const activeDeckId = usePlayerStore((s) => s.activeDeckId);
  const lastMix = usePlayerStore((s) => s.transitionHistory[0]);
  const isCrossfading = usePlayerStore((s) => s.isCrossfading);
  const fetchTransitionHistory = usePlayerStore((s) => s.fetchTransitionHistory);

  useEffect(() => {
    void fetchTransitionHistory();
  }, [fetchTransitionHistory]);

  const markers = useMemo(() => {
    if (!plan) return {};
    const out: Marker = { time: plan.outgoing_start_cue, label: 'Mix out' };
    const into: Marker = { time: plan.incoming_start_cue, label: 'Mix in' };
    return activeDeckId === 'A' ? { A: out, B: into } : { A: into, B: out };
  }, [plan, activeDeckId]);

  return (
    <section aria-label="Mix view" className="glass rounded-3xl overflow-hidden">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 px-5 py-3 min-h-18">
        <MixStatus />
        {lastMix && !isCrossfading && (
          <div className="flex items-center gap-2 min-w-0 text-xs text-zinc-500">
            <span className="truncate">Last mix: {lastMix.to_track_title}</span>
            <RateMix mix={lastMix} />
          </div>
        )}
      </div>
      <div className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
        <DeckLane deckId="A" marker={markers.A} />
        <DeckLane deckId="B" marker={markers.B} />
      </div>
    </section>
  );
}

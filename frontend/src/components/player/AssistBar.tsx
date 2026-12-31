/**
 * AutoMix AI — Assisted Mode
 *
 * Suggests the next song and how it would be mixed in, and waits for a yes.
 * Without one, the current song simply plays to its end.
 */

import { useState } from 'react';
import { Check, ChevronDown, X } from 'lucide-react';
import { mixKey, selectDecks, trackFromRecommendation, usePlayerStore } from '../../stores/usePlayerStore';
import { formatTime, transitionLabel } from '../../utils/format';
import { Button } from '../common/Button';

const SUGGESTIONS = 3;

function Suggestions({ onChosen }: { onChosen: () => void }) {
  const recommendations = usePlayerStore((s) => s.recommendations);
  const nextId = usePlayerStore((s) => selectDecks(s).incoming.track?.id);
  const history = usePlayerStore((s) => s.playbackHistory);
  const chooseNext = usePlayerStore((s) => s.chooseNext);

  const heard = new Set(history.map((t) => t.id));
  const fresh = recommendations.filter((r) => r.track_id !== nextId && !heard.has(r.track_id));
  if (fresh.length === 0) return <p className="text-xs text-zinc-500">Looking for songs that fit.</p>;
  return (
    <div className="flex flex-wrap gap-2">
      {fresh.slice(0, SUGGESTIONS).map((rec) => (
        <Button
          key={rec.track_id}
          size="sm"
          variant="secondary"
          className="max-w-full"
          onClick={() => {
            void chooseNext(trackFromRecommendation(rec));
            onChosen();
          }}
        >
          <span className="truncate">{rec.title}</span>
          <span className="text-zinc-400 tabular-nums">{Math.round(rec.overall_score)}%</span>
        </Button>
      ))}
    </div>
  );
}

export function AssistBar() {
  const active = usePlayerStore((s) => s.mode === 'assisted' && s.currentTrack !== null && !s.isCrossfading);
  const next = usePlayerStore((s) => selectDecks(s).incoming.track);
  const plan = usePlayerStore((s) => s.transitionPlan);
  const approved = usePlayerStore((s) => s.approvedMix !== null && s.approvedMix === mixKey(s));
  const untilMix = usePlayerStore((s) =>
    s.transitionPlan ? Math.max(0, Math.round(s.transitionPlan.outgoing_start_cue - s.currentTime)) : 0
  );
  const setMixApproved = usePlayerStore((s) => s.setMixApproved);
  const [showOthers, setShowOthers] = useState(false);

  if (!active) return null;

  const how = plan ? transitionLabel(plan.transition_type).toLowerCase() : 'mix';
  return (
    <section
      aria-label="Suggested mix"
      className="shrink-0 px-4 py-2.5 bg-[#16162a] border-t border-indigo-400/25 flex flex-col gap-2"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <p className="flex-1 basis-52 min-w-0 text-sm truncate">
          {!next ? (
            'Pick the next song'
          ) : approved ? (
            <>
              <span className="text-zinc-400">Mixes into </span>
              <span className="font-medium">{next.title}</span>
              <span className="text-zinc-400 tabular-nums"> in {formatTime(untilMix)}</span>
            </>
          ) : (
            <>
              <span className="text-zinc-400">Suggested {how}: </span>
              <span className="font-medium">{next.title}</span>
            </>
          )}
        </p>
        {next && (
          <div className="flex items-center gap-2">
            {approved ? (
              <Button size="sm" variant="secondary" onClick={() => setMixApproved(false)}>
                <X size={14} />
                Cancel mix
              </Button>
            ) : (
              <Button size="sm" disabled={!plan} onClick={() => setMixApproved(true)}>
                <Check size={14} />
                Approve mix
              </Button>
            )}
            <Button size="sm" variant="ghost" aria-expanded={showOthers} onClick={() => setShowOthers(!showOthers)}>
              Other songs
              <ChevronDown size={14} className={showOthers ? 'rotate-180' : ''} />
            </Button>
          </div>
        )}
      </div>
      {(!next || showOthers) && <Suggestions onChosen={() => setShowOthers(false)} />}
    </section>
  );
}

/** AutoMix AI — Log of recent automatic transitions. */

import { useEffect } from 'react';
import { ArrowRight } from 'lucide-react';
import { usePlayerStore } from '../../stores/usePlayerStore';
import { RateMix } from './RateMix';
import { parseApiDate, scoreTone, transitionLabel } from '../../utils/format';

const timeFormat = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});

export function TransitionHistoryCard() {
  const transitionHistory = usePlayerStore((s) => s.transitionHistory);
  const fetchTransitionHistory = usePlayerStore((s) => s.fetchTransitionHistory);

  useEffect(() => {
    void fetchTransitionHistory();
  }, [fetchTransitionHistory]);

  return (
    <section aria-label="Recent transitions" className="glass rounded-3xl p-5 sm:p-6">
      <h2 className="mb-3 font-semibold">Recent transitions</h2>
      {transitionHistory.length === 0 ? (
        <p className="py-4 text-sm text-zinc-500">Mixes appear here after they play.</p>
      ) : (
        <ul className="divide-y divide-white/[0.05]">
          {transitionHistory.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5 text-sm">
              <span className="flex flex-1 basis-64 items-center gap-2 min-w-0">
                <span className="truncate">{item.from_track_title}</span>
                <ArrowRight size={14} className="shrink-0 text-zinc-600" />
                <span className="truncate">{item.to_track_title}</span>
              </span>
              <span className="text-xs text-zinc-500">{transitionLabel(item.transition_type)}</span>
              {item.transition_duration != null && (
                <span className="text-xs text-zinc-500 tabular-nums">{item.transition_duration.toFixed(1)}s</span>
              )}
              {item.transition_score != null && (
                <span
                  className={`px-1.5 py-0.5 rounded-md border text-[11px] font-semibold tabular-nums ${scoreTone(item.transition_score)}`}
                >
                  {Math.round(item.transition_score)}
                </span>
              )}
              <time className="w-28 text-right text-xs text-zinc-500 tabular-nums">
                {timeFormat.format(parseApiDate(item.created_at))}
              </time>
              <RateMix mix={item} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

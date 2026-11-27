/**
 * AutoMix AI — Transition History Card Component
 *
 * Displays a log of recently executed automated transitions,
 * including transition scores, durations, mixing strategies, and timestamps.
 */

import { useEffect } from 'react';
import { History, Zap, RefreshCw } from 'lucide-react';
import { usePlayerStore } from '../../stores/usePlayerStore';

export function TransitionHistoryCard() {
  const { transitionHistory, fetchTransitionHistory } = usePlayerStore();

  useEffect(() => {
    void fetchTransitionHistory();
  }, [fetchTransitionHistory]);

  const getScoreColor = (score?: number | null) => {
    if (!score) return 'text-zinc-500 bg-white/5 border-white/5';
    if (score >= 90) return 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20';
    if (score >= 80) return 'text-indigo-400 bg-indigo-500/10 border-indigo-500/20';
    if (score >= 70) return 'text-amber-400 bg-amber-500/10 border-amber-500/20';
    return 'text-rose-400 bg-rose-500/10 border-rose-500/20';
  };

  const formatTimestamp = (isoStr: string) => {
    try {
      const d = new Date(isoStr);
      return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    } catch {
      return isoStr;
    }
  };

  return (
    <div className="glass rounded-2xl p-6 border border-white/5 flex flex-col gap-4">
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-white/5">
        <div className="flex items-center gap-2">
          <History size={18} className="text-cyan-400" />
          <h3 className="text-base font-bold text-white">Transition &amp; Mixing History</h3>
        </div>
        <button
          onClick={() => void fetchTransitionHistory()}
          className="text-xs px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-zinc-300 transition-colors cursor-pointer border border-white/10 flex items-center gap-1.5"
          title="Refresh transition logs"
        >
          <RefreshCw size={12} />
          Refresh
        </button>
      </div>

      {transitionHistory.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-8 text-center text-zinc-500 gap-2">
          <Zap size={32} className="text-zinc-600 animate-pulse" />
          <p className="text-sm font-medium">No automated transitions recorded yet</p>
          <p className="text-xs text-zinc-600">
            Execute transitions manually or enable Smart Mix / AI DJ mode to see live logs.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/5 text-zinc-500 font-semibold uppercase tracking-wider">
                <th className="py-2 px-3">Time</th>
                <th className="py-2 px-3">Outgoing &rarr; Incoming</th>
                <th className="py-2 px-3 text-center">Score</th>
                <th className="py-2 px-3">Type</th>
                <th className="py-2 px-3 text-right">Duration</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {transitionHistory.map((item) => (
                <tr key={item.id} className="hover:bg-white/[0.02] transition-colors">
                  <td className="py-2.5 px-3 text-zinc-400 font-mono">
                    {formatTimestamp(item.created_at)}
                  </td>
                  <td className="py-2.5 px-3">
                    <div className="flex items-center gap-1.5 font-medium">
                      <span className="text-indigo-400 max-w-[140px] truncate">
                        {item.from_track_title}
                      </span>
                      <span className="text-zinc-600">&rarr;</span>
                      <span className="text-cyan-400 max-w-[140px] truncate">
                        {item.to_track_title}
                      </span>
                    </div>
                  </td>
                  <td className="py-2.5 px-3 text-center">
                    {item.transition_score !== undefined && item.transition_score !== null ? (
                      <span
                        className={`inline-block px-2 py-0.5 rounded-md font-bold font-mono border ${getScoreColor(
                          item.transition_score
                        )}`}
                      >
                        {Math.round(item.transition_score)}
                      </span>
                    ) : (
                      <span className="text-zinc-600">—</span>
                    )}
                  </td>
                  <td className="py-2.5 px-3">
                    <span className="px-2 py-0.5 rounded bg-white/5 text-zinc-300 font-mono text-[10px] uppercase">
                      {item.transition_type ? item.transition_type.replace('_', ' ') : 'Mix'}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-right text-zinc-300 font-mono">
                    {item.transition_duration ? `${item.transition_duration}s` : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

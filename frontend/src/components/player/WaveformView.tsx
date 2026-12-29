/**
 * AutoMix AI — Waveform seek bar
 *
 * Shows the song's shape and doubles as the scrubber: click, drag, or use the
 * arrow keys. Falls back to a flat line until the waveform has loaded.
 */

import { useEffect, useMemo, useState } from 'react';
import { usePlayerStore } from '../../stores/usePlayerStore';
import { getWaveform } from '../../services/api';
import { formatTime } from '../../utils/format';

const BAR_COUNT = 90;
const KEY_STEP_SECONDS = 5;

const average = (values: number[]) => values.reduce((sum, v) => sum + v, 0) / values.length;

/** Reduce to BAR_COUNT bars, stretched so loud masters still show their shape. */
function toBars(peaks: number[]): number[] {
  if (peaks.length === 0) return [];
  const count = Math.min(BAR_COUNT, peaks.length);
  const step = peaks.length / count;
  const levels = Array.from({ length: count }, (_, i) =>
    average(peaks.slice(Math.floor(i * step), Math.ceil((i + 1) * step)))
  );
  const low = Math.min(...levels);
  const range = Math.max(...levels) - low || 1;
  return levels.map((level) => 0.2 + 0.8 * ((level - low) / range));
}

export function WaveformView() {
  const trackId = usePlayerStore((s) => s.currentTrack?.id);
  const currentTime = usePlayerStore((s) => s.currentTime);
  const duration = usePlayerStore((s) => s.duration);
  const seek = usePlayerStore((s) => s.seek);

  const [waveform, setWaveform] = useState<{ trackId: number; peaks: number[] } | null>(null);
  // While dragging, the bar follows the pointer and the song keeps playing
  const [dragRatio, setDragRatio] = useState<number | null>(null);

  useEffect(() => {
    if (!trackId) return;
    let cancelled = false;
    getWaveform(trackId)
      .then((data) => {
        if (!cancelled) setWaveform({ trackId, peaks: data.peaks });
      })
      .catch(() => {
        // The flat line stays; seeking works without a waveform
      });
    return () => {
      cancelled = true;
    };
  }, [trackId]);

  const bars = useMemo(() => toBars(waveform?.peaks ?? []), [waveform]);
  const hasBars = bars.length > 0 && waveform?.trackId === trackId;
  const enabled = duration > 0;
  const ratio = dragRatio ?? (enabled ? Math.min(1, currentTime / duration) : 0);

  const ratioAt = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    const targets: Record<string, number> = {
      ArrowRight: currentTime + KEY_STEP_SECONDS,
      ArrowLeft: currentTime - KEY_STEP_SECONDS,
      Home: 0,
    };
    if (!enabled || !(e.key in targets)) return;
    e.preventDefault();
    seek(Math.max(0, Math.min(duration, targets[e.key])));
  };

  return (
    <div className="flex items-center gap-3 w-full text-[11px] text-zinc-400 tabular-nums">
      <span className="w-9 text-right">{formatTime(ratio * duration)}</span>
      <div
        role="slider"
        tabIndex={enabled ? 0 : -1}
        aria-label="Seek"
        aria-disabled={!enabled}
        aria-valuemin={0}
        aria-valuemax={Math.round(duration)}
        aria-valuenow={Math.round(ratio * duration)}
        aria-valuetext={`${formatTime(ratio * duration)} of ${formatTime(duration)}`}
        onKeyDown={handleKeyDown}
        onPointerDown={(e) => {
          if (!enabled) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          setDragRatio(ratioAt(e));
        }}
        onPointerMove={(e) => dragRatio !== null && setDragRatio(ratioAt(e))}
        onPointerUp={(e) => {
          if (dragRatio === null) return;
          seek(ratioAt(e) * duration);
          setDragRatio(null);
        }}
        onPointerCancel={() => setDragRatio(null)}
        className={`relative flex-1 min-w-0 h-7 flex items-center rounded touch-none ${
          enabled ? 'cursor-pointer' : ''
        }`}
      >
        {hasBars ? (
          <div className="flex items-center gap-px sm:gap-[2px] w-full h-full">
            {bars.map((peak, i) => (
              <span
                key={i}
                className={`flex-1 rounded-full max-md:even:hidden ${
                  (i + 0.5) / bars.length <= ratio ? 'bg-indigo-400' : 'bg-white/20'
                }`}
                style={{ height: `${peak * 100}%` }}
              />
            ))}
          </div>
        ) : (
          <div className="w-full h-1 rounded-full bg-white/15 overflow-hidden">
            <div className="h-full bg-indigo-400" style={{ width: `${ratio * 100}%` }} />
          </div>
        )}
      </div>
      <span className="w-9">{formatTime(duration)}</span>
    </div>
  );
}

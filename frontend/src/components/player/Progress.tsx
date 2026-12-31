/** The song's progress as a thin line: click, drag, or use the arrow keys to seek. */

import { useState } from 'react';
import { usePlayerStore } from '../../stores/usePlayerStore';
import { formatTime } from '../../utils/format';

const KEY_STEP_SECONDS = 5;

export function Progress({ className = '' }: { className?: string }) {
  const currentTime = usePlayerStore((s) => s.currentTime);
  const duration = usePlayerStore((s) => s.duration);
  const seek = usePlayerStore((s) => s.seek);
  // While dragging, the line follows the pointer and the song keeps playing
  const [dragRatio, setDragRatio] = useState<number | null>(null);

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
    e.stopPropagation();
    seek(Math.max(0, Math.min(duration, targets[e.key])));
  };

  return (
    <div className={`flex items-center gap-2.5 text-[11px] text-zinc-300 tabular-nums ${className}`}>
      <span className="w-8 text-right">{formatTime(ratio * duration)}</span>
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
        className={`group flex-1 min-w-0 h-4 flex items-center rounded-full touch-none ${enabled ? 'cursor-pointer' : ''}`}
      >
        <div className="w-full h-1 group-hover:h-1.5 rounded-full bg-white/20 overflow-hidden transition-[height]">
          <div className="h-full rounded-full bg-white/85" style={{ width: `${ratio * 100}%` }} />
        </div>
      </div>
      <span className="w-8">{formatTime(duration)}</span>
    </div>
  );
}

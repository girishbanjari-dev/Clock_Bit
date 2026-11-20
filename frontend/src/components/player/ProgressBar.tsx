import { usePlayerStore } from '../../stores/usePlayerStore';

function fmt(s?: number | null): string {
  if (!s || s <= 0) return '0:00';
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, '0')}`;
}

export function ProgressBar() {
  const { currentTime, duration, seek } = usePlayerStore();
  const pct = duration > 0 ? (currentTime / duration) * 100 : 0;

  const handleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = (e.clientX - rect.left) / rect.width;
    seek(ratio * duration);
  };

  return (
    <div className="flex items-center gap-2 w-full max-w-xl">
      <span className="text-[10px] text-zinc-500 w-8 text-right tabular-nums">{fmt(currentTime)}</span>
      <div
        onClick={handleClick}
        className="relative flex-1 h-1 bg-white/10 rounded-full cursor-pointer group"
      >
        <div
          className="absolute left-0 top-0 h-full rounded-full gradient-accent group-hover:h-1.5 group-hover:-top-[1px] transition-all"
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="text-[10px] text-zinc-500 w-8 tabular-nums">{fmt(duration)}</span>
    </div>
  );
}

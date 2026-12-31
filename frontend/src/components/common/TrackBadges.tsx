import { camelot } from '../../utils/format';

interface TrackBadgesProps {
  bpm?: number | null;
  musicalKey?: string | null;
}

/** Tempo and Camelot key. */
export function TrackBadges({ bpm, musicalKey }: TrackBadgesProps) {
  const key = camelot(musicalKey);
  if (!bpm && !key) return null;
  return (
    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium tabular-nums whitespace-nowrap">
      {bpm ? (
        <span className="px-1.5 py-0.5 rounded-md bg-white/[0.07] text-zinc-300">{Math.round(bpm)} BPM</span>
      ) : null}
      {key && (
        <span
          className="px-1.5 py-0.5 rounded-md bg-violet-500/15 text-violet-300"
          title={musicalKey ?? undefined}
        >
          {key}
        </span>
      )}
    </span>
  );
}

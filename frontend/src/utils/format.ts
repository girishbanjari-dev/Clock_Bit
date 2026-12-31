/** Seconds as m:ss. */
export function formatTime(seconds?: number | null): string {
  if (!seconds || seconds <= 0 || !isFinite(seconds)) return '0:00';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

/** A song length, or a dash when it is unknown. */
export const formatDuration = (seconds?: number | null): string =>
  seconds && seconds > 0 ? formatTime(seconds) : '—';

/** A long total, e.g. "6h 12m". */
export function formatTotal(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.round((seconds % 3600) / 60);
  return hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;
}

/** A file size, such as 3.2 GB. */
export function formatBytes(bytes: number): string {
  const [size, unit] = bytes >= 1e9 ? [bytes / 1e9, 'GB'] : [bytes / 1e6, 'MB'];
  return `${size.toFixed(size < 10 ? 1 : 0)} ${unit}`;
}

export const plural = (count: number, noun: string): string =>
  `${count} ${count === 1 ? noun : noun.replace(/([^aeiou])y$/, '$1ie').concat('s')}`;

/** The API sends UTC without a zone, which browsers would read as local time. */
export function parseApiDate(iso: string): Date {
  return new Date(/(Z|[+-]\d\d:\d\d)$/.test(iso) ? iso : `${iso}Z`);
}

/** Camelot code from a display key such as "8B (C Maj)". */
export const camelot = (key?: string | null): string | null => key?.trim().split(/[\s/(]/)[0] || null;

const TRANSITION_LABELS: Record<string, string> = {
  bass_swap: 'Bass swap',
  filter: 'Filter blend',
  breakdown: 'Breakdown mix',
  echo: 'Echo out',
  loop: 'Loop out',
  soft_fade: 'Soft fade',
  beat_match: 'Beat-matched mix',
};

/** The name of a kind of transition, including kinds only found in older history. */
export const transitionLabel = (type?: string | null): string =>
  TRANSITION_LABELS[type ?? ''] ?? (type ?? 'mix').replaceAll('_', ' ').replace(/^./, (c) => c.toUpperCase());

/** Badge colours for a 0-100 compatibility score. */
export function scoreTone(score: number): string {
  if (score >= 85) return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
  if (score >= 70) return 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30';
  if (score >= 55) return 'bg-amber-500/15 text-amber-300 border-amber-500/30';
  return 'bg-white/5 text-zinc-400 border-white/10';
}

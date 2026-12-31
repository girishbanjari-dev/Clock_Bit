/** Narrowing the library down by tempo and key. */

export interface TempoRange {
  min: number;
  max: number;
}

export const TEMPO_RANGES = {
  any: { min: 0, max: Infinity },
  slow: { min: 0, max: 90 },
  medium: { min: 90, max: 110 },
  upbeat: { min: 110, max: 130 },
  fast: { min: 130, max: Infinity },
} as const satisfies Record<string, TempoRange>;

export type TempoFilter = keyof typeof TEMPO_RANGES;

/** Largest tempo difference that can still be beat-matched, as a share. */
const MATCHABLE_GAP = 0.16;

interface Song {
  bpm?: number | null;
  musicalKey?: string | null;
}

function parseKey(key?: string | null): { hour: number; letter: string } | null {
  const match = /^\s*(1[0-2]|[1-9])([AB])\b/i.exec(key ?? '');
  return match ? { hour: Number(match[1]), letter: match[2].toUpperCase() } : null;
}

/** Whether two keys are the same, relative, or next to each other on the Camelot wheel. */
export function keysFit(a?: string | null, b?: string | null): boolean {
  const x = parseKey(a);
  const y = parseKey(b);
  if (!x || !y) return false;
  const apart = Math.min((x.hour - y.hour + 12) % 12, (y.hour - x.hour + 12) % 12);
  return apart === 0 || (apart === 1 && x.letter === y.letter);
}

/** Whether two tempos can be matched, counting one in half or double time if needed. */
export function temposFit(a?: number | null, b?: number | null): boolean {
  if (!a || !b) return false;
  return [1, 2, 0.5].some((factor) => Math.abs((b * factor) / a - 1) <= MATCHABLE_GAP);
}

export function inTempoRange(song: Song, filter: TempoFilter): boolean {
  if (filter === 'any') return true;
  const { min, max } = TEMPO_RANGES[filter];
  return !!song.bpm && song.bpm >= min && song.bpm < max;
}

/** Every Camelot key, in the order of the wheel. */
export const CAMELOT_KEYS = Array.from({ length: 12 }, (_, i) => [`${i + 1}A`, `${i + 1}B`]).flat();

export interface Filters {
  format: 'all' | 'mp3' | 'wav' | 'flac';
  tempo: TempoFilter;
  /** A Camelot key, or an empty string for all. */
  key: string;
  /** Only songs that can be beat-matched and are in a fitting key. */
  fitsCurrent: boolean;
}

export const NO_FILTERS: Filters = { format: 'all', tempo: 'any', key: '', fitsCurrent: false };

/** @param current The song playing now, if any. */
export function passesFilters(
  song: Song & { id: number; format: string },
  filters: Filters,
  current: (Song & { id: number }) | null
): boolean {
  const { format, tempo, key, fitsCurrent } = filters;
  if (format !== 'all' && song.format.toLowerCase() !== format) return false;
  if (!inTempoRange(song, tempo)) return false;
  if (key && !keysFit(key, song.musicalKey)) return false;
  if (!fitsCurrent || !current) return true;
  return (
    song.id !== current.id && temposFit(current.bpm, song.bpm) && keysFit(current.musicalKey, song.musicalKey)
  );
}

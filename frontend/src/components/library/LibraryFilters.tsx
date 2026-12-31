import { X } from 'lucide-react';
import { usePlayerStore } from '../../stores/usePlayerStore';
import { CAMELOT_KEYS, NO_FILTERS, type Filters, type TempoFilter } from '../../utils/libraryFilter';
import { Button } from '../common/Button';

const TEMPOS: { value: TempoFilter; label: string }[] = [
  { value: 'any', label: 'Any tempo' },
  { value: 'slow', label: 'Under 90 BPM' },
  { value: 'medium', label: '90 to 110 BPM' },
  { value: 'upbeat', label: '110 to 130 BPM' },
  { value: 'fast', label: '130 BPM and up' },
];

const FORMATS: { value: Filters['format']; label: string }[] = [
  { value: 'all', label: 'Any format' },
  { value: 'mp3', label: 'MP3' },
  { value: 'wav', label: 'WAV' },
  { value: 'flac', label: 'FLAC' },
];

const SELECT =
  'h-9 pl-3 pr-8 rounded-xl bg-white/[0.06] border border-white/10 text-sm text-zinc-200 hover:bg-white/10 [&>option]:bg-[#1b1b28]';

export function LibraryFilters({ filters, onChange }: { filters: Filters; onChange: (filters: Filters) => void }) {
  const currentTitle = usePlayerStore((s) => s.currentTrack?.title);
  const change = (patch: Partial<Filters>) => onChange({ ...filters, ...patch });
  const filtered = JSON.stringify(filters) !== JSON.stringify(NO_FILTERS);

  return (
    <div role="group" aria-label="Filters" className="mb-4 flex flex-wrap items-center gap-2">
      <select
        aria-label="Tempo"
        value={filters.tempo}
        onChange={(e) => change({ tempo: e.target.value as TempoFilter })}
        className={SELECT}
      >
        {TEMPOS.map(({ value, label }) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
      <select aria-label="Key" value={filters.key} onChange={(e) => change({ key: e.target.value })} className={SELECT}>
        <option value="">Any key</option>
        {CAMELOT_KEYS.map((key) => (
          <option key={key} value={key}>
            Fits {key}
          </option>
        ))}
      </select>
      <select
        aria-label="Format"
        value={filters.format}
        onChange={(e) => change({ format: e.target.value as Filters['format'] })}
        className={SELECT}
      >
        {FORMATS.map(({ value, label }) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
      {currentTitle && (
        <button
          type="button"
          aria-pressed={filters.fitsCurrent}
          title={`Songs that can be beat-matched with ${currentTitle}, in a fitting key`}
          onClick={() => change({ fitsCurrent: !filters.fitsCurrent })}
          className={`h-9 px-3 rounded-xl border text-sm transition-colors ${
            filters.fitsCurrent
              ? 'bg-indigo-500/20 border-indigo-400/50 text-indigo-200'
              : 'bg-white/[0.06] border-white/10 text-zinc-200 hover:bg-white/10'
          }`}
        >
          Mixes with current song
        </button>
      )}
      {filtered && (
        <Button size="sm" variant="ghost" onClick={() => onChange(NO_FILTERS)}>
          <X size={14} />
          Clear
        </Button>
      )}
    </div>
  );
}

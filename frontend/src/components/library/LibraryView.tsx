import { useEffect, useState, useMemo } from 'react';
import { Library, Filter } from 'lucide-react';
import { useLibraryStore } from '../../stores/useLibraryStore';
import { TrackList } from './TrackList';
import { ImportButton } from './ImportButton';

const FORMAT_FILTERS = ['ALL', 'MP3', 'WAV', 'FLAC'] as const;
type FormatFilter = typeof FORMAT_FILTERS[number];

export function LibraryView() {
  const { tracks, loading, fetchTracks } = useLibraryStore();
  const [selectedFormat, setSelectedFormat] = useState<FormatFilter>('ALL');

  useEffect(() => {
    void fetchTracks();
  }, [fetchTracks]);

  const filteredTracks = useMemo(() => {
    if (selectedFormat === 'ALL') return tracks;
    return tracks.filter((t) => t.format.toUpperCase() === selectedFormat);
  }, [tracks, selectedFormat]);

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div className="flex items-center gap-3">
          <Library size={24} className="text-indigo-400" />
          <h1 className="text-2xl font-bold">Library</h1>
          <span className="text-sm text-zinc-500 ml-2">
            {filteredTracks.length} {filteredTracks.length === 1 ? 'track' : 'tracks'}
          </span>
        </div>
        <div className="flex items-center gap-3">
          {/* Format Filter Chips */}
          <div className="flex items-center gap-1 bg-white/5 p-1 rounded-xl border border-white/5">
            <Filter size={13} className="text-zinc-500 ml-1.5 mr-0.5" />
            {FORMAT_FILTERS.map((fmt) => (
              <button
                key={fmt}
                onClick={() => setSelectedFormat(fmt)}
                className={`px-2.5 py-1 text-xs rounded-lg font-medium transition-all cursor-pointer ${
                  selectedFormat === fmt
                    ? 'gradient-accent text-white shadow-sm'
                    : 'text-zinc-400 hover:text-white hover:bg-white/5'
                }`}
              >
                {fmt}
              </button>
            ))}
          </div>

          <ImportButton />
        </div>
      </div>

      <div className="glass rounded-2xl overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <div className="animate-spin rounded-full border-2 border-white/10 border-t-indigo-500 w-6 h-6" />
          </div>
        ) : (
          <TrackList tracks={filteredTracks} />
        )}
      </div>
    </div>
  );
}

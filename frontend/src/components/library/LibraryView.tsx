import { useEffect, useMemo, useState } from 'react';
import { Library, SearchX, Shuffle, WifiOff } from 'lucide-react';
import { searchTracks, useLibraryStore } from '../../stores/useLibraryStore';
import { usePlayerStore } from '../../stores/usePlayerStore';
import { formatTotal, plural } from '../../utils/format';
import { Button } from '../common/Button';
import { EmptyState } from '../common/EmptyState';
import { LoadingSpinner } from '../common/LoadingSpinner';
import { SegmentedControl } from '../common/SegmentedControl';
import { ImportButton } from './ImportButton';
import { TrackList } from './TrackList';

const FORMATS = [
  { value: 'all', label: 'All' },
  { value: 'mp3', label: 'MP3' },
  { value: 'wav', label: 'WAV' },
  { value: 'flac', label: 'FLAC' },
] as const;

const ANALYSIS_POLL_MS = 4000;

export function LibraryView() {
  const { tracks, loading, error, searchQuery, setSearchQuery, fetchTracks } = useLibraryStore();
  const [format, setFormat] = useState<(typeof FORMATS)[number]['value']>('all');

  useEffect(() => {
    void fetchTracks();
  }, [fetchTracks]);

  // Results of background analysis show up on their own
  const analyzing = tracks.some((t) => t.analysisStatus === 'pending' || t.analysisStatus === 'processing');
  useEffect(() => {
    if (!analyzing) return;
    const timer = setInterval(() => void fetchTracks(), ANALYSIS_POLL_MS);
    return () => clearInterval(timer);
  }, [analyzing, fetchTracks]);

  const visible = useMemo(
    () => searchTracks(tracks, searchQuery).filter((t) => format === 'all' || t.format.toLowerCase() === format),
    [tracks, searchQuery, format]
  );

  const handleSmartShuffle = async () => {
    const { setShuffleMode, play } = usePlayerStore.getState();
    await setShuffleMode('smart');
    await play(visible[Math.floor(Math.random() * visible.length)], visible);
  };

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Library</h1>
          <p className="mt-1 text-sm text-zinc-500">
            {plural(visible.length, 'song')}
            {visible.length > 0 && ` · ${formatTotal(visible.reduce((sum, t) => sum + (t.duration || 0), 0))}`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SegmentedControl label="Format" options={FORMATS} value={format} onChange={setFormat} />
          {visible.length > 1 && (
            <Button variant="secondary" onClick={() => void handleSmartShuffle()}>
              <Shuffle size={16} />
              Smart Shuffle
            </Button>
          )}
          <ImportButton />
        </div>
      </div>

      {visible.length > 0 ? (
        <TrackList tracks={visible} />
      ) : loading ? (
        <div className="py-20">
          <LoadingSpinner />
        </div>
      ) : error ? (
        <EmptyState
          icon={WifiOff}
          title="Your library could not be loaded"
          action={<Button onClick={() => void fetchTracks()}>Try again</Button>}
        >
          {error}
        </EmptyState>
      ) : tracks.length === 0 ? (
        <EmptyState icon={Library} title="Your library is empty">
          Import MP3, WAV or FLAC files to start mixing.
        </EmptyState>
      ) : (
        <EmptyState
          icon={SearchX}
          title="No songs match"
          action={
            <Button
              variant="secondary"
              onClick={() => {
                setSearchQuery('');
                setFormat('all');
              }}
            >
              Show all songs
            </Button>
          }
        >
          Try a different search or format.
        </EmptyState>
      )}
    </div>
  );
}

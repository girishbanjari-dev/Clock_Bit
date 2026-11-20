import { useEffect } from 'react';
import { Library } from 'lucide-react';
import { useLibraryStore } from '../../stores/useLibraryStore';
import { TrackList } from './TrackList';
import { ImportButton } from './ImportButton';

export function LibraryView() {
  const { tracks, loading, fetchTracks } = useLibraryStore();

  useEffect(() => {
    void fetchTracks();
  }, [fetchTracks]);

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <Library size={24} className="text-indigo-400" />
          <h1 className="text-2xl font-bold">Library</h1>
          <span className="text-sm text-zinc-500 ml-2">{tracks.length} tracks</span>
        </div>
        <ImportButton />
      </div>

      <div className="glass rounded-2xl overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <div className="animate-spin rounded-full border-2 border-white/10 border-t-indigo-500 w-6 h-6" />
          </div>
        ) : (
          <TrackList tracks={tracks} />
        )}
      </div>
    </div>
  );
}

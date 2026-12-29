import { useEffect } from 'react';
import { ArrowRight, Pause, Play, Shuffle, WifiOff } from 'lucide-react';
import { useLibraryStore } from '../../stores/useLibraryStore';
import { usePlayerStore } from '../../stores/usePlayerStore';
import { usePlaylistStore } from '../../stores/usePlaylistStore';
import { useUIStore } from '../../stores/useUIStore';
import { formatDuration, formatTotal } from '../../utils/format';
import { Button } from '../common/Button';
import { EmptyState } from '../common/EmptyState';
import { TrackArt } from '../common/TrackArt';
import { TrackBadges } from '../common/TrackBadges';
import { ImportButton } from '../library/ImportButton';

const RECENT_COUNT = 9;

export function DashboardView() {
  const { tracks, error, fetchTracks } = useLibraryStore();
  const { playlists, fetchPlaylists } = usePlaylistStore();
  const setActiveView = useUIStore((s) => s.setActiveView);
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const { play, togglePlay, setShuffleMode } = usePlayerStore.getState();

  useEffect(() => {
    void fetchTracks();
    void fetchPlaylists();
  }, [fetchTracks, fetchPlaylists]);

  const analyzed = tracks.filter((t) => t.bpm);
  const averageBpm = analyzed.reduce((sum, t) => sum + (t.bpm ?? 0), 0) / analyzed.length;
  const stats = [
    { label: 'Songs', value: tracks.length },
    { label: 'Playing time', value: formatTotal(tracks.reduce((sum, t) => sum + (t.duration || 0), 0)) },
    { label: 'Playlists', value: playlists.length },
    { label: 'Average tempo', value: analyzed.length > 0 ? `${Math.round(averageBpm)} BPM` : '—' },
  ];

  const handleStartMix = async () => {
    await setShuffleMode('smart');
    await play(tracks[Math.floor(Math.random() * tracks.length)], tracks);
  };

  if (error && tracks.length === 0) {
    return (
      <EmptyState
        icon={WifiOff}
        title="AutoMix can't reach its server"
        action={<Button onClick={() => void fetchTracks()}>Try again</Button>}
      >
        {error}
      </EmptyState>
    );
  }

  return (
    <div className="space-y-10">
      <section className="relative overflow-hidden rounded-3xl p-6 sm:p-10 bg-[radial-gradient(circle_at_85%_10%,#6d4be0_0%,#352a86_38%,#191734_78%)]">
        <h1 className="max-w-lg text-3xl sm:text-4xl font-semibold tracking-tight leading-tight text-balance">
          {tracks.length > 0 ? 'Your music, mixed without a gap' : 'Bring your music to start mixing'}
        </h1>
        <p className="mt-3 max-w-md text-sm sm:text-base text-indigo-100/80">
          {tracks.length > 0
            ? 'AutoMix orders songs by tempo, key and energy, then blends each one into the next.'
            : 'Import MP3, WAV or FLAC files. AutoMix finds their tempo and key, then blends them together.'}
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          {tracks.length > 0 ? (
            <>
              <button
                type="button"
                onClick={() => void handleStartMix()}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white text-[#1c1a3a] text-sm font-semibold hover:bg-indigo-50"
              >
                <Shuffle size={16} />
                Start a mix
              </button>
              <button
                type="button"
                onClick={() => setActiveView('automix')}
                className="px-5 py-2.5 rounded-xl bg-white/10 text-sm font-medium hover:bg-white/15"
              >
                Open DJ Studio
              </button>
            </>
          ) : (
            <ImportButton />
          )}
        </div>
      </section>

      {tracks.length > 0 && (
        <>
          <dl className="grid grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-5">
            {stats.map(({ label, value }) => (
              <div key={label} className="flex flex-col-reverse">
                <dt className="text-sm text-zinc-500">{label}</dt>
                <dd className="text-2xl font-semibold tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>

          <section>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-lg font-semibold">Recently added</h2>
              <Button variant="ghost" size="sm" onClick={() => setActiveView('library')} className="-mr-3">
                See all
                <ArrowRight size={14} />
              </Button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2">
              {tracks.slice(0, RECENT_COUNT).map((t) => {
                const isCurrent = currentTrack?.id === t.id;
                const playingThis = isCurrent && isPlaying;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => void (isCurrent ? togglePlay() : play(t, tracks))}
                    aria-label={`${playingThis ? 'Pause' : 'Play'} ${t.title}`}
                    className={`group flex items-center gap-3 p-2.5 rounded-xl text-left transition-colors ${
                      isCurrent ? 'bg-indigo-500/15' : 'bg-white/[0.035] hover:bg-white/[0.08]'
                    }`}
                  >
                    <span className="relative">
                      <TrackArt track={t} playing={playingThis} className="w-12 h-12" />
                      <span className="absolute inset-0 flex items-center justify-center rounded-lg bg-black/50 opacity-0 group-hover:opacity-100">
                        {playingThis ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}
                      </span>
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className={`block text-sm font-medium truncate ${isCurrent ? 'text-indigo-200' : ''}`}>
                        {t.title}
                      </span>
                      <span className="block text-xs text-zinc-500 truncate">{t.artist}</span>
                    </span>
                    <span className="flex flex-col items-end gap-1 text-xs text-zinc-500 tabular-nums">
                      <TrackBadges bpm={t.bpm} />
                      {formatDuration(t.duration)}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        </>
      )}
    </div>
  );
}

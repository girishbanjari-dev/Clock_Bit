import { useEffect, useMemo } from 'react';
import { Disc3, Pause, Play, Shuffle, WifiOff } from 'lucide-react';
import { useLibraryStore } from '../../stores/useLibraryStore';
import { trackFromRecommendation, usePlayerStore } from '../../stores/usePlayerStore';
import { useUIStore } from '../../stores/useUIStore';
import type { Track } from '../../types';
import { formatTotal, plural } from '../../utils/format';
import { Button } from '../common/Button';
import { EmptyState } from '../common/EmptyState';
import { PageHeader } from '../common/PageHeader';
import { Shelf } from '../common/Shelf';
import { TrackArt } from '../common/TrackArt';
import { AddMusicButtons } from '../library/AddMusicButtons';

const SHELF_SIZE = 16;
/** Fewer songs than this don't make a mix of their own. */
const SMALLEST_MIX = 4;

async function startMix(songs: Track[]) {
  const { setShuffleMode, play } = usePlayerStore.getState();
  await setShuffleMode('smart');
  await play(songs[Math.floor(Math.random() * songs.length)], songs);
}

/** A tall card that starts a mix of some songs. */
function MixCard({ title, desc, songs, cover }: { title: string; desc: string; songs: Track[]; cover: Track }) {
  return (
    <li className="shrink-0">
      <button
        type="button"
        onClick={() => void startMix(songs)}
        aria-label={`Start ${title}`}
        className="group relative block w-52 sm:w-60 h-72 sm:h-80 rounded-3xl overflow-hidden text-left shadow-xl shadow-black/30"
      >
        <TrackArt
          track={cover}
          size="large"
          className="absolute! inset-0 rounded-3xl transition-transform duration-500 group-hover:scale-105"
        />
        <span className="absolute inset-0 bg-gradient-to-b from-black/25 via-transparent to-black/75" />
        <span className="absolute inset-x-0 bottom-0 p-4 pr-16">
          <span className="block text-lg font-bold leading-tight">{title}</span>
          <span className="mt-0.5 block text-xs text-white/80">{desc}</span>
        </span>
        <span className="glass-clear backdrop-blur-md absolute right-3.5 bottom-3.5 w-10 h-10 rounded-full flex items-center justify-center">
          <Play size={17} fill="currentColor" className="ml-0.5" />
        </span>
      </button>
    </li>
  );
}

function SongTile({ track, songs }: { track: Track; songs: Track[] }) {
  const isCurrent = usePlayerStore((s) => s.currentTrack?.id === track.id);
  const isPlaying = usePlayerStore((s) => s.isPlaying && s.currentTrack?.id === track.id);
  const { play, togglePlay } = usePlayerStore.getState();

  return (
    <li className="shrink-0 w-36 sm:w-44">
      <button
        type="button"
        onClick={() => void (isCurrent ? togglePlay() : play(track, songs))}
        aria-label={`${isPlaying ? 'Pause' : 'Play'} ${track.title}`}
        className="group block w-full rounded-2xl text-left"
      >
        <span className="relative block">
          <TrackArt
            track={track}
            size="large"
            playing={isPlaying}
            className="w-full aspect-square rounded-2xl shadow-lg shadow-black/30"
          />
          <span className="glass-clear backdrop-blur-md absolute right-2.5 bottom-2.5 w-9 h-9 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity">
            {isPlaying ? (
              <Pause size={16} fill="currentColor" />
            ) : (
              <Play size={16} fill="currentColor" className="ml-0.5" />
            )}
          </span>
        </span>
        <span className="mt-2 block text-sm font-medium truncate">{track.title}</span>
        <span className="block text-xs text-zinc-400 truncate">{track.artist || 'Unknown Artist'}</span>
      </button>
    </li>
  );
}

export function DashboardView() {
  const { tracks, error, fetchTracks } = useLibraryStore();
  const setActiveView = useUIStore((s) => s.setActiveView);
  const currentTitle = usePlayerStore((s) => s.currentTrack?.title);
  const recommendations = usePlayerStore((s) => s.recommendations);

  useEffect(() => {
    void fetchTracks();
  }, [fetchTracks]);

  const mixes = useMemo(() => {
    const byEnergy = tracks.filter((t) => t.energy != null).sort((a, b) => b.energy! - a.energy!);
    const third = Math.floor(byEnergy.length / 3);
    const groups = [
      { title: 'Your mix', desc: `All ${plural(tracks.length, 'song')}, in an order that flows`, songs: tracks },
      { title: 'High energy', desc: 'The liveliest third of your library', songs: byEnergy.slice(0, third) },
      { title: 'Take it easy', desc: 'The calmest third of your library', songs: byEnergy.slice(-third).reverse() },
    ].filter((group) => group.songs.length >= SMALLEST_MIX);
    // Each shows a different song, one with a cover where there is one
    const used = new Set<number>();
    return groups.map((group) => {
      const free = group.songs.filter((t) => !used.has(t.id));
      const cover = free.find((t) => t.coverColor) ?? free[0] ?? group.songs[0];
      used.add(cover.id);
      return { ...group, cover };
    });
  }, [tracks]);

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

  if (tracks.length === 0) {
    return (
      <>
        <PageHeader title="Home" />
        <div className="glass rounded-3xl p-7 sm:p-10">
          <h2 className="text-2xl font-bold tracking-tight">Bring your music to start mixing</h2>
          <p className="mt-2 mb-6 max-w-md text-sm text-zinc-300">
            Add the folder with your MP3, WAV or FLAC files. AutoMix plays them from there without copying them, finds their tempo
            and key, and blends them together.
          </p>
          <div className="flex flex-wrap gap-2">
            <AddMusicButtons />
          </div>
        </div>
      </>
    );
  }

  const matches = recommendations.slice(0, SHELF_SIZE).map(trackFromRecommendation);
  return (
    <>
      <PageHeader
        title="Home"
        subtitle={`${plural(tracks.length, 'song')} · ${formatTotal(tracks.reduce((sum, t) => sum + (t.duration || 0), 0))}`}
      >
        <Button onClick={() => void startMix(tracks)}>
          <Shuffle size={16} />
          Start a mix
        </Button>
        <Button variant="secondary" onClick={() => setActiveView('automix')}>
          <Disc3 size={16} />
          Open DJ Studio
        </Button>
      </PageHeader>

      <div className="space-y-7">
        {mixes.length > 0 && (
          <Shelf title="Mixes for you">
            {mixes.map((mix) => (
              <MixCard key={mix.title} {...mix} />
            ))}
          </Shelf>
        )}
        {currentTitle && matches.length > 0 && (
          <Shelf title={`Mixes well with ${currentTitle}`}>
            {matches.map((t) => (
              <SongTile key={t.id} track={t} songs={matches} />
            ))}
          </Shelf>
        )}
        <Shelf title="Recently added" onOpen={() => setActiveView('library')}>
          {tracks.slice(0, SHELF_SIZE).map((t) => (
            <SongTile key={t.id} track={t} songs={tracks} />
          ))}
        </Shelf>
      </div>
    </>
  );
}

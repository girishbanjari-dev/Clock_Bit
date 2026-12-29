import { Music } from 'lucide-react';
import type { Track } from '../../types';

interface TrackArtProps {
  track?: Pick<Track, 'title' | 'album'> | null;
  /** Shows moving equalizer bars over the art. */
  playing?: boolean;
  className?: string;
}

/** Hue in the app's cyan-to-pink range; songs from one album share it. */
function hueFor(text: string): number {
  let hash = 0;
  for (const char of text) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return 190 + (hash % 150);
}

/** Generated cover art, so songs can be told apart at a glance. */
export function TrackArt({ track, playing = false, className = 'w-10 h-10' }: TrackArtProps) {
  const known = track?.album && track.album !== 'Unknown Album' ? track.album : track?.title;
  const hue = hueFor(known ?? '');
  return (
    <div
      aria-hidden
      className={`shrink-0 rounded-lg flex items-center justify-center overflow-hidden ${
        track ? 'text-white' : 'bg-white/5 text-zinc-600'
      } ${className}`}
      style={
        track
          ? { background: `linear-gradient(140deg, hsl(${hue} 62% 48%), hsl(${hue + 45} 58% 24%))` }
          : undefined
      }
    >
      {playing ? (
        <span className="flex items-end gap-0.5 h-4">
          {[0, 0.3, 0.15].map((delay) => (
            <span
              key={delay}
              className="eq-bar w-[3px] h-full rounded-full bg-white"
              style={{ animationDelay: `${delay}s` }}
            />
          ))}
        </span>
      ) : (
        <Music size={16} className="opacity-80" />
      )}
    </div>
  );
}

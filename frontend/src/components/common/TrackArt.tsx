import { useState } from 'react';
import { Music } from 'lucide-react';
import type { Track } from '../../types';
import { coverUrl, generatedArt } from '../../utils/cover';

interface TrackArtProps {
  track?: (Pick<Track, 'title'> & Partial<Pick<Track, 'id' | 'album' | 'coverColor' | 'fileHash'>>) | null;
  /** Shows moving equalizer bars over the art. */
  playing?: boolean;
  size?: 'small' | 'large';
  className?: string;
}

/** The album cover of a song, or generated art if its file has none. */
export function TrackArt({ track, playing = false, size = 'small', className = 'w-10 h-10 rounded-lg' }: TrackArtProps) {
  const [broken, setBroken] = useState<string | null>(null);
  const url = track ? coverUrl(track, size) : null;
  const cover = url !== broken ? url : null;

  return (
    <div
      aria-hidden
      className={`relative shrink-0 flex items-center justify-center overflow-hidden ${
        track ? 'text-white' : 'bg-white/[0.07] text-white/40'
      } ${/\brounded/.test(className) ? '' : 'rounded-lg'} ${className}`}
      style={track && !cover ? { backgroundImage: generatedArt(track) } : undefined}
    >
      {cover && (
        <img
          src={cover}
          alt=""
          loading="lazy"
          decoding="async"
          draggable={false}
          onError={() => setBroken(cover)}
          className="absolute inset-0 w-full h-full object-cover"
        />
      )}
      {playing ? (
        <span className="absolute inset-0 flex items-center justify-center bg-black/45">
          <span className="flex items-end gap-0.5 h-4">
            {[0, 0.3, 0.15].map((delay) => (
              <span
                key={delay}
                className="eq-bar w-[3px] h-full rounded-full bg-white"
                style={{ animationDelay: `${delay}s` }}
              />
            ))}
          </span>
        </span>
      ) : (
        !cover && <Music className="w-[38%] h-[38%] max-w-14 max-h-14 opacity-75" strokeWidth={1.75} />
      )}
    </div>
  );
}

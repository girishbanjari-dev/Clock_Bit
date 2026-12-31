/**
 * AutoMix AI — Full Player
 *
 * The song over the whole window: its cover, its waveform and its lyrics.
 */

import { useEffect, useState } from 'react';
import { ChevronDown, ListMusic, MessageSquareQuote } from 'lucide-react';
import { selectDecks, usePlayerStore } from '../../stores/usePlayerStore';
import { useUIStore } from '../../stores/useUIStore';
import { coverUrl, generatedArt } from '../../utils/cover';
import { IconButton } from '../common/IconButton';
import { TrackArt } from '../common/TrackArt';
import { TrackBadges } from '../common/TrackBadges';
import { LyricsPanel } from './LyricsPanel';
import { PlaybackControls } from './PlaybackControls';
import { VolumeControl } from './VolumeControl';
import { WaveformView } from './WaveformView';

function FullPlayer({ onClose }: { onClose: () => void }) {
  const track = usePlayerStore((s) => s.currentTrack);
  const mixingInto = usePlayerStore((s) => (s.isCrossfading ? selectDecks(s).incoming.track?.title : null));
  const { queueOpen, toggleQueue } = useUIStore();
  const [showLyrics, setShowLyrics] = useState(true);
  // Read before the close button takes the focus
  const [opener] = useState(() => document.activeElement);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      // The queue lies on top, so it closes first
      if (e.key === 'Escape' && !e.defaultPrevented && !useUIStore.getState().queueOpen) onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      if (opener instanceof HTMLElement) opener.focus();
    };
  }, [onClose, opener]);

  const cover = track && coverUrl(track, 'small');
  const picture = track ? (cover ? `url("${cover}")` : generatedArt(track)) : undefined;

  return (
    <div role="dialog" aria-modal="true" aria-label="Now playing" className="fade-in fixed inset-0 z-40 isolate flex flex-col">
      <div aria-hidden className="ambient ambient-vivid absolute!">
        <div key={picture} className="ambient-picture" style={{ backgroundImage: picture }} />
      </div>

      <div className="shrink-0 flex items-center justify-between px-4 sm:px-6 pt-3 sm:pt-5">
        <IconButton label="Close the full player" autoFocus onClick={onClose}>
          <ChevronDown size={24} />
        </IconButton>
        <span className="flex gap-1">
          <IconButton label="Lyrics" active={showLyrics} onClick={() => setShowLyrics(!showLyrics)}>
            <MessageSquareQuote size={19} />
          </IconButton>
          <IconButton label="Queue" active={queueOpen} onClick={toggleQueue}>
            <ListMusic size={19} />
          </IconButton>
        </span>
      </div>

      {/* On phones the lyrics lie between the song and its controls */}
      <div
        className={`flex-1 min-h-0 w-full max-w-[90rem] mx-auto px-5 sm:px-10 pb-5 sm:pb-8 grid gap-x-16 gap-y-4 ${
          showLyrics
            ? 'grid-rows-[auto_minmax(0,1fr)_auto] md:grid-rows-[minmax(0,1fr)_auto] md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]'
            : 'grid-rows-[minmax(0,1fr)_auto] max-w-3xl!'
        }`}
      >
        <div
          className={`min-w-0 min-h-0 flex gap-4 items-center ${
            showLyrics ? 'md:flex-col md:items-stretch md:justify-end' : 'flex-col justify-end'
          }`}
        >
          <div
            className={`shrink-0 mx-auto ${
              showLyrics ? 'w-16 md:w-[min(100%,calc(100dvh-24rem))]' : 'w-[min(100%,calc(100dvh-24rem))]'
            }`}
          >
            <TrackArt
              key={track?.id}
              track={track}
              size="large"
              className={`cover-in w-full aspect-square shadow-2xl shadow-black/50 ${
                showLyrics ? 'rounded-2xl md:rounded-3xl' : 'rounded-3xl'
              }`}
            />
          </div>
          <div className="flex-1 md:flex-none min-w-0 w-full flex items-center justify-between gap-4">
            <div className="min-w-0">
              <h2 className="text-lg md:text-2xl font-bold tracking-tight truncate">{track?.title ?? 'Not playing'}</h2>
              <p className="text-sm md:text-base text-white/70 truncate">
                {mixingInto ? `Mixing into ${mixingInto}` : track ? track.artist || 'Unknown Artist' : 'Play a song'}
              </p>
            </div>
            <span className="hidden sm:block">
              <TrackBadges bpm={track?.bpm} musicalKey={track?.musicalKey} />
            </span>
          </div>
        </div>

        {showLyrics && (
          <div className="min-w-0 min-h-0 md:row-span-2 md:col-start-2 md:row-start-1">
            <LyricsPanel />
          </div>
        )}

        <div className="min-w-0 flex flex-col items-center gap-3">
          <WaveformView />
          <PlaybackControls large />
          <VolumeControl className="hidden sm:flex" />
        </div>
      </div>
    </div>
  );
}

export function NowPlaying() {
  const open = useUIStore((s) => s.lyricsOpen);
  const setLyricsOpen = useUIStore((s) => s.setLyricsOpen);
  const [close] = useState(() => () => setLyricsOpen(false));
  return open ? <FullPlayer onClose={close} /> : null;
}

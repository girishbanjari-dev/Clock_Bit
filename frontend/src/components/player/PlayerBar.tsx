import { Music, Sparkles, ListMusic, Mic2 } from 'lucide-react';
import { usePlayerStore } from '../../stores/usePlayerStore';
import { useUIStore } from '../../stores/useUIStore';
import { PlaybackControls } from './PlaybackControls';
import { ProgressBar } from './ProgressBar';
import { VolumeControl } from './VolumeControl';
import { QueueDrawer } from './QueueDrawer';
import { LyricsDrawer } from './LyricsDrawer';
import { CompactLyrics } from './CompactLyrics';
import type { PlayerMode } from '../../types';

const MODES: { value: PlayerMode; label: string }[] = [
  { value: 'normal', label: 'Normal' },
  { value: 'smart-mix', label: 'Smart Mix' },
  { value: 'ai-dj', label: 'AI DJ' },
];

export function PlayerBar() {
  const {
    currentTrack,
    queue,
    queueIndex,
    mode,
    setMode,
    isPlaying,
    isCrossfading,
    activeDeckId,
    deckA,
    deckB,
    isSmartShuffle,
  } = usePlayerStore();

  const { queueOpen, toggleQueue, lyricsOpen, toggleLyrics } = useUIStore();

  const incomingDeck = activeDeckId === 'A' ? deckB : deckA;
  const currentIdx = queueIndex >= 0 ? queueIndex : 0;
  const upcomingCount = Math.max(0, queue.length - currentIdx - 1);

  return (
    <div className="fixed bottom-0 left-0 right-0 h-24 bg-[#12121a]/95 backdrop-blur-xl border-t border-white/5 flex items-center px-4 z-40">
      {/* Track info */}
      <div className="flex items-center gap-3 w-72 min-w-0">
        <div
          className={`w-12 h-12 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
            currentTrack && isPlaying
              ? 'gradient-accent text-white shadow-md shadow-indigo-500/20'
              : 'bg-white/5 text-zinc-500'
          }`}
        >
          <Music size={20} className={currentTrack && isPlaying ? 'animate-pulse' : ''} />
        </div>
        {currentTrack ? (
          <div className="min-w-0">
            <p className="text-sm font-medium truncate">{currentTrack.title}</p>
            <p className="text-xs text-zinc-500 truncate">{currentTrack.artist || 'Unknown Artist'}</p>
            {isCrossfading && incomingDeck.track ? (
              <div className="flex items-center gap-1.5 mt-0.5 text-[10px] text-cyan-300 font-semibold animate-pulse">
                <Sparkles size={11} className="text-cyan-400 shrink-0" />
                <span className="truncate">Automixing into {incomingDeck.track.title}...</span>
              </div>
            ) : (currentTrack.bpm || currentTrack.musicalKey) ? (
              <div className="flex items-center gap-1.5 mt-0.5">
                {currentTrack.bpm && (
                  <span className="text-[9px] font-mono px-1 rounded bg-indigo-500/15 text-indigo-300 font-semibold">
                    {Math.round(currentTrack.bpm)} BPM
                  </span>
                )}
                {currentTrack.musicalKey && (
                  <span className="text-[9px] font-mono px-1 rounded bg-purple-500/15 text-purple-300 font-semibold">
                    {currentTrack.musicalKey}
                  </span>
                )}
                {isSmartShuffle && (
                  <span className="text-[9px] font-mono px-1 rounded bg-emerald-500/15 text-emerald-300 font-semibold">
                    Harmonic Match
                  </span>
                )}
              </div>
            ) : null}
          </div>
        ) : (
          <div className="min-w-0">
            <p className="text-sm text-zinc-500">No track playing</p>
          </div>
        )}
      </div>

      {/* Center controls */}
      <div className="flex-1 flex flex-col items-center gap-1">
        <CompactLyrics />
        <PlaybackControls />
        <ProgressBar />
      </div>

      {/* Right controls */}
      <div className="flex items-center gap-3 w-64 justify-end">
        <VolumeControl />

        {/* Live Synced Lyrics Button */}
        <button
          onClick={toggleLyrics}
          className={`relative p-2 rounded-lg transition-colors cursor-pointer ${
            lyricsOpen
              ? 'text-indigo-400 bg-indigo-500/15 border border-indigo-500/30'
              : 'text-zinc-400 hover:text-white hover:bg-white/5'
          }`}
          title="Live Synced Lyrics (LRCLIB Open-Source API)"
        >
          <Mic2 size={18} />
        </button>

        {/* Up Next / AutoMix Queue Button */}
        <button
          onClick={toggleQueue}
          className={`relative p-2 rounded-lg transition-colors cursor-pointer ${
            queueOpen
              ? 'text-indigo-400 bg-indigo-500/15 border border-indigo-500/30'
              : 'text-zinc-400 hover:text-white hover:bg-white/5'
          }`}
          title="AutoMix Queue / Up Next"
        >
          <ListMusic size={18} />
          {upcomingCount > 0 && (
            <span className="absolute -top-1 -right-1 px-1 min-w-[16px] h-4 rounded-full bg-indigo-500 text-[9px] font-bold text-white flex items-center justify-center">
              {upcomingCount > 99 ? '99+' : upcomingCount}
            </span>
          )}
        </button>

        {/* Mode selector */}
        <div className="flex bg-white/5 rounded-lg p-0.5">
          {MODES.map((m) => (
            <button
              key={m.value}
              onClick={() => setMode(m.value)}
              className={`px-2 py-1 text-[10px] rounded-md font-medium transition-all cursor-pointer ${
                mode === m.value
                  ? 'gradient-accent text-white'
                  : 'text-zinc-500 hover:text-zinc-300'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {/* Up Next / AutoMix Queue Drawer */}
      <QueueDrawer />

      {/* Live Synced Lyrics Drawer */}
      <LyricsDrawer />
    </div>
  );
}

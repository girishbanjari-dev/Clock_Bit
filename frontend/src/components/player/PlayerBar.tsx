import { Music } from 'lucide-react';
import { usePlayerStore } from '../../stores/usePlayerStore';
import { PlaybackControls } from './PlaybackControls';
import { ProgressBar } from './ProgressBar';
import { VolumeControl } from './VolumeControl';
import type { PlayerMode } from '../../types';

const MODES: { value: PlayerMode; label: string }[] = [
  { value: 'normal', label: 'Normal' },
  { value: 'smart-mix', label: 'Smart Mix' },
  { value: 'ai-dj', label: 'AI DJ' },
];

export function PlayerBar() {
  const { currentTrack, mode, setMode, isPlaying } = usePlayerStore();

  return (
    <div className="fixed bottom-0 left-0 right-0 h-24 bg-[#12121a]/95 backdrop-blur-xl border-t border-white/5 flex items-center px-4 z-40">
      {/* Track info */}
      <div className="flex items-center gap-3 w-64 min-w-0">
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
            {(currentTrack.bpm || currentTrack.musicalKey) && (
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
              </div>
            )}
          </div>
        ) : (
          <div className="min-w-0">
            <p className="text-sm text-zinc-500">No track playing</p>
          </div>
        )}
      </div>

      {/* Center controls */}
      <div className="flex-1 flex flex-col items-center gap-1">
        <PlaybackControls />
        <ProgressBar />
      </div>

      {/* Right controls */}
      <div className="flex items-center gap-4 w-56 justify-end">
        <VolumeControl />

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
    </div>
  );
}

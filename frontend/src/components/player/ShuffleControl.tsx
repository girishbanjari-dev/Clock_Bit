import { useState, useRef, useEffect } from 'react';
import { Shuffle, Sparkles, Disc3, Info, SlidersHorizontal } from 'lucide-react';
import { usePlayerStore } from '../../stores/usePlayerStore';
import type { ShuffleMode } from '../../types';

const SHUFFLE_MODES: { value: ShuffleMode; label: string; desc: string; color: string }[] = [
  {
    value: 'off',
    label: 'Off',
    desc: 'Sequential playlist playback',
    color: 'text-zinc-400',
  },
  {
    value: 'normal',
    label: 'Normal Shuffle',
    desc: 'Fisher-Yates random ordering without repetition',
    color: 'text-blue-400',
  },
  {
    value: 'smart',
    label: 'Smart Shuffle',
    desc: '6-factor harmonic key, BPM & energy compatibility',
    color: 'text-indigo-400',
  },
  {
    value: 'ai-dj',
    label: 'AI DJ Mode',
    desc: 'Autonomous dual-deck transition & phrase mixing',
    color: 'text-cyan-400',
  },
];

export function ShuffleControl() {
  const {
    shuffleMode,
    cycleShuffleMode,
    setShuffleMode,
    currentTrack,
    shuffleSettings,
    updateShuffleSettings,
    queue,
    queueIndex,
  } = usePlayerStore();

  const [isOpen, setIsOpen] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);

  // Close popover when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (popoverRef.current && !popoverRef.current.contains(event.target as Node)) {
        setIsOpen(false);
        setShowSettings(false);
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  const activeModeConfig = SHUFFLE_MODES.find((m) => m.value === shuffleMode) || SHUFFLE_MODES[0];
  const upcomingTrack = queueIndex + 1 < queue.length ? queue[queueIndex + 1] : null;

  return (
    <div className="relative inline-block" ref={popoverRef}>
      {/* Trigger Button */}
      <div className="flex items-center">
        <button
          onClick={() => void cycleShuffleMode()}
          className={`relative p-2 rounded-lg transition-all cursor-pointer flex items-center justify-center ${
            shuffleMode === 'off'
              ? 'text-zinc-500 hover:text-zinc-300 hover:bg-white/5'
              : shuffleMode === 'normal'
              ? 'text-blue-400 bg-blue-500/15 border border-blue-500/30'
              : shuffleMode === 'smart'
              ? 'text-indigo-400 bg-indigo-500/20 shadow-sm shadow-indigo-500/20 border border-indigo-500/30'
              : 'text-cyan-400 bg-cyan-500/20 shadow-sm shadow-cyan-500/20 border border-cyan-500/30 animate-pulse'
          }`}
          title={`Shuffle Mode: ${activeModeConfig.label}. Click to cycle, or right-click / hover for details.`}
        >
          {shuffleMode === 'ai-dj' ? (
            <Disc3 size={17} className="animate-spin" style={{ animationDuration: '6s' }} />
          ) : (
            <Shuffle size={17} />
          )}

          {(shuffleMode === 'smart' || shuffleMode === 'ai-dj') && (
            <Sparkles size={9} className="absolute -top-0.5 -right-0.5 text-indigo-300 animate-pulse" />
          )}
        </button>

        {/* Small disclosure pill for the details card */}
        {shuffleMode !== 'off' && (
          <button
            onClick={() => setIsOpen(!isOpen)}
            className="ml-1 p-1 text-[10px] text-zinc-500 hover:text-zinc-300 cursor-pointer rounded hover:bg-white/5"
            title="View Shuffle & AutoMix Details"
          >
            <Info size={12} />
          </button>
        )}
      </div>

      {/* Floating Detailed Popover Card */}
      {isOpen && (
        <div className="absolute bottom-12 left-1/2 -translate-x-1/2 w-80 bg-[#12121e]/98 backdrop-blur-xl border border-white/10 rounded-2xl shadow-2xl p-4 text-xs z-50 animate-in fade-in zoom-in-95 duration-150">
          <div className="flex items-center justify-between pb-2.5 mb-2.5 border-b border-white/10">
            <div>
              <p className="font-bold text-white text-sm flex items-center gap-1.5">
                {activeModeConfig.label}
              </p>
              <p className="text-[11px] text-zinc-400">{activeModeConfig.desc}</p>
            </div>
            <button
              onClick={() => setShowSettings(!showSettings)}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
              title="Shuffle Configuration"
            >
              <SlidersHorizontal size={14} />
            </button>
          </div>

          {/* Mode Switcher Chips */}
          <div className="grid grid-cols-4 gap-1 mb-3 bg-white/5 p-1 rounded-xl">
            {SHUFFLE_MODES.map((m) => (
              <button
                key={m.value}
                onClick={() => void setShuffleMode(m.value)}
                className={`py-1 text-[10px] font-semibold rounded-lg transition-all cursor-pointer text-center ${
                  shuffleMode === m.value
                    ? 'gradient-accent text-white shadow-sm'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                {m.value === 'ai-dj' ? 'AI DJ' : m.value === 'smart' ? 'Smart' : m.value === 'normal' ? 'Normal' : 'Off'}
              </button>
            ))}
          </div>

          {/* Settings Panel (if toggled) */}
          {showSettings ? (
            <div className="space-y-3 py-1">
              <p className="text-[10px] uppercase font-bold text-indigo-400 tracking-wider">
                Smart Shuffle Preferences
              </p>

              <div>
                <label className="text-[11px] text-zinc-400 block mb-1">
                  Diversity Style: <span className="text-white capitalize">{shuffleSettings.diversity_level}</span>
                </label>
                <div className="flex gap-1">
                  {(['similarity', 'balanced', 'variety'] as const).map((lvl) => (
                    <button
                      key={lvl}
                      onClick={() => updateShuffleSettings({ diversity_level: lvl })}
                      className={`flex-1 py-1 rounded text-[10px] capitalize cursor-pointer border ${
                        shuffleSettings.diversity_level === lvl
                          ? 'bg-indigo-500/20 border-indigo-500 text-indigo-300'
                          : 'bg-white/5 border-transparent text-zinc-400 hover:text-white'
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-[11px] text-zinc-400 block mb-1">
                  Energy Transition Flow: <span className="text-white capitalize">{shuffleSettings.energy_preference}</span>
                </label>
                <div className="flex gap-1">
                  {(['smooth', 'balanced', 'energetic'] as const).map((style) => (
                    <button
                      key={style}
                      onClick={() => updateShuffleSettings({ energy_preference: style })}
                      className={`flex-1 py-1 rounded text-[10px] capitalize cursor-pointer border ${
                        shuffleSettings.energy_preference === style
                          ? 'bg-indigo-500/20 border-indigo-500 text-indigo-300'
                          : 'bg-white/5 border-transparent text-zinc-400 hover:text-white'
                      }`}
                    >
                      {style}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between text-[11px] text-zinc-400 pt-1 border-t border-white/5">
                <span>Exclude Last Played:</span>
                <span className="text-white font-mono">{shuffleSettings.recent_exclusion_count} tracks</span>
              </div>
            </div>
          ) : (
            /* Active Transition & Compatibility Info */
            <div className="space-y-2.5">
              {currentTrack && (
                <div className="bg-white/[0.02] p-2 rounded-xl border border-white/5">
                  <span className="text-[10px] uppercase text-zinc-500 block font-medium">Currently Playing</span>
                  <p className="text-xs font-semibold text-white truncate">{currentTrack.title}</p>
                  <div className="flex items-center gap-1.5 mt-0.5 text-[10px] text-zinc-400 font-mono">
                    {currentTrack.bpm && <span>{Math.round(currentTrack.bpm)} BPM</span>}
                    {currentTrack.musicalKey && <span>· {currentTrack.musicalKey}</span>}
                  </div>
                </div>
              )}

              {upcomingTrack ? (
                <div className="bg-gradient-to-r from-indigo-950/30 to-purple-950/20 p-2.5 rounded-xl border border-indigo-500/20">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] uppercase text-indigo-300 font-bold flex items-center gap-1">
                      <Sparkles size={11} />
                      Next Song in AutoMix
                    </span>
                    {upcomingTrack.smartShuffleScore && (
                      <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                        {Math.round(upcomingTrack.smartShuffleScore)}% Match
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-semibold text-white truncate">{upcomingTrack.title}</p>
                  <p className="text-[11px] text-zinc-400 truncate">{upcomingTrack.artist || 'Unknown'}</p>

                  {/* Musical Compatibility Details */}
                  <div className="grid grid-cols-2 gap-1.5 mt-2 pt-2 border-t border-white/5 text-[10px]">
                    <div>
                      <span className="text-zinc-500 block">Tempo Shift</span>
                      <span className="text-zinc-300 font-mono">
                        {currentTrack?.bpm && upcomingTrack.bpm
                          ? `Δ ${Math.abs(Math.round(currentTrack.bpm - upcomingTrack.bpm))} BPM`
                          : 'Beat Synchronized'}
                      </span>
                    </div>
                    <div>
                      <span className="text-zinc-500 block">Camelot Key</span>
                      <span className="text-purple-300 font-mono">
                        {upcomingTrack.musicalKey || 'Key Compatible'}
                      </span>
                    </div>
                  </div>

                  {upcomingTrack.smartShuffleReason && (
                    <p className="mt-1.5 text-[10px] text-zinc-400 italic">
                      "{upcomingTrack.smartShuffleReason}"
                    </p>
                  )}
                </div>
              ) : (
                <div className="text-center py-3 text-zinc-500">
                  <p className="text-xs">No upcoming track queued.</p>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * AutoMix AI — Central DJ Mixer & Crossfader Component
 *
 * Provides the interactive Equal-Power Crossfader, automated transition trigger,
 * transition duration controls, and master balance visualizer.
 */

import { Sliders, Disc3, Sparkles, Shield, Flame, Activity } from 'lucide-react';
import { usePlayerStore } from '../../stores/usePlayerStore';

export function MixerSection() {
  const {
    crossfadePosition,
    setCrossfadePosition,
    autoCrossfade,
    isCrossfading,
    activeDeckId,
    mode,
    setMode,
    bassManagement,
    vocalProtection,
    beatMatching,
    transitionDuration,
    setBassManagement,
    setVocalProtection,
    setBeatMatching,
    setTransitionDuration,
    transitionPlan,
    executeSmartTransition,
  } = usePlayerStore();

  const targetDeck = activeDeckId === 'A' ? 'Deck B' : 'Deck A';

  // Calculate percentage for visual balance
  const deckAPercent = Math.round(((1.0 - crossfadePosition) / 2.0) * 100);
  const deckBPercent = 100 - deckAPercent;

  const handleAutoTransition = () => {
    const outgoing = activeDeckId === 'A' ? usePlayerStore.getState().deckA.track : usePlayerStore.getState().deckB.track;
    const incoming = activeDeckId === 'A' ? usePlayerStore.getState().deckB.track : usePlayerStore.getState().deckA.track;

    if (
      transitionPlan &&
      outgoing &&
      incoming &&
      transitionPlan.from_track_id === outgoing.id &&
      transitionPlan.to_track_id === incoming.id
    ) {
      void executeSmartTransition();
    } else {
      void autoCrossfade(transitionDuration);
    }
  };

  return (
    <div className="glass rounded-2xl p-6 border border-white/5 flex flex-col items-center justify-between">
      {/* Mixer Header */}
      <div className="w-full flex items-center justify-between pb-3 border-b border-white/5 mb-5">
        <div className="flex items-center gap-2">
          <Sliders size={18} className="text-indigo-400" />
          <h3 className="text-sm font-bold tracking-wider uppercase text-zinc-300">
            Master DJ Mixer
          </h3>
        </div>

        {/* Playback Mode */}
        <div className="flex items-center gap-1 bg-white/5 p-1 rounded-xl border border-white/5 text-xs">
          {(['normal', 'smart-mix', 'ai-dj'] as const).map((m) => (
            <button
              key={m}
              onClick={() => setMode(m)}
              className={`px-2.5 py-1 rounded-lg font-medium transition-all cursor-pointer ${
                mode === m
                  ? 'gradient-accent text-white shadow-sm'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              {m === 'normal' ? 'Normal' : m === 'smart-mix' ? 'Smart Mix' : 'AI DJ'}
            </button>
          ))}
        </div>
      </div>

      {/* AutoMix Transition Section */}
      <div className="w-full bg-[#12121a]/80 border border-white/5 rounded-2xl p-4 my-2 text-center space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-zinc-400 flex items-center gap-1.5">
            <Sparkles size={14} className="text-indigo-400" />
            AutoMix Transition
          </span>
          <div className="flex items-center gap-1">
            {[5, 8, 12, 16].map((dur) => (
              <button
                key={dur}
                onClick={() => setTransitionDuration(dur)}
                className={`text-[11px] px-2 py-0.5 rounded-md font-mono transition-colors ${
                  transitionDuration === dur
                    ? 'bg-indigo-500/30 text-indigo-300 font-bold border border-indigo-500/40'
                    : 'bg-white/5 text-zinc-500 hover:text-zinc-300'
                }`}
              >
                {dur}s
              </button>
            ))}
          </div>
        </div>

        <button
          onClick={handleAutoTransition}
          disabled={isCrossfading}
          className={`w-full py-3 px-4 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer shadow-lg ${
            isCrossfading
              ? 'bg-indigo-500/20 text-indigo-300 animate-pulse cursor-not-allowed'
              : 'gradient-accent text-white hover:opacity-90 shadow-indigo-500/20'
          }`}
        >
          <Disc3 size={16} className={isCrossfading ? 'animate-spin' : ''} />
          {isCrossfading
            ? `Transitioning to ${targetDeck}...`
            : `Transition to ${targetDeck} (${transitionDuration}s)`}
        </button>

        {/* Phase 6: Advanced AI Mixing Feature Toggles */}
        <div className="grid grid-cols-3 gap-2 pt-1 text-[10px]">
          <button
            onClick={() => setBassManagement(!bassManagement)}
            className={`py-1.5 px-2 rounded-lg flex items-center justify-center gap-1 font-semibold transition-all cursor-pointer border ${
              bassManagement
                ? 'bg-indigo-500/15 border-indigo-500/30 text-indigo-300'
                : 'bg-white/5 border-white/5 text-zinc-500'
            }`}
          >
            <Flame size={11} className={bassManagement ? 'text-indigo-400' : 'text-zinc-600'} />
            Bass Swap
          </button>

          <button
            onClick={() => setVocalProtection(!vocalProtection)}
            className={`py-1.5 px-2 rounded-lg flex items-center justify-center gap-1 font-semibold transition-all cursor-pointer border ${
              vocalProtection
                ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                : 'bg-white/5 border-white/5 text-zinc-500'
            }`}
          >
            <Shield size={11} className={vocalProtection ? 'text-emerald-400' : 'text-zinc-600'} />
            Vocal Guard
          </button>

          <button
            onClick={() => setBeatMatching(!beatMatching)}
            className={`py-1.5 px-2 rounded-lg flex items-center justify-center gap-1 font-semibold transition-all cursor-pointer border ${
              beatMatching
                ? 'bg-cyan-500/15 border-cyan-500/30 text-cyan-300'
                : 'bg-white/5 border-white/5 text-zinc-500'
            }`}
          >
            <Activity size={11} className={beatMatching ? 'text-cyan-400' : 'text-zinc-600'} />
            Beat Sync
          </button>
        </div>
      </div>

      {/* Crossfader Section */}
      <div className="w-full mt-6 space-y-3">
        <div className="flex items-center justify-between text-xs font-mono font-bold px-1">
          <span className="text-indigo-400 flex items-center gap-1">
            DECK A ({deckAPercent}%)
          </span>
          <span className="text-zinc-500 text-[10px]">EQUAL-POWER CROSSFADER</span>
          <span className="text-cyan-400 flex items-center gap-1">
            DECK B ({deckBPercent}%)
          </span>
        </div>

        {/* Crossfader Track */}
        <div className="relative w-full h-10 bg-[#0d0d14] rounded-xl border border-white/10 p-1 flex items-center shadow-inner">
          {/* Center line */}
          <div className="absolute left-1/2 top-1 bottom-1 w-0.5 bg-white/10 -translate-x-1/2 pointer-events-none" />

          {/* HTML Slider overlaid */}
          <input
            type="range"
            min={-1.0}
            max={1.0}
            step={0.01}
            value={crossfadePosition}
            onChange={(e) => setCrossfadePosition(Number(e.target.value))}
            className="w-full h-full opacity-0 cursor-pointer absolute inset-0 z-20"
          />

          {/* Styled crossfader cap */}
          <div
            className="absolute top-1 bottom-1 w-12 bg-gradient-to-b from-[#2a2a3d] to-[#1a1a28] border border-white/20 rounded-lg shadow-md flex items-center justify-center pointer-events-none transition-all duration-75"
            style={{
              left: `calc(${((crossfadePosition + 1) / 2) * 100}% - ${((crossfadePosition + 1) / 2) * 48}px)`,
            }}
          >
            <div className="w-1 h-5 bg-white/40 rounded-full" />
          </div>
        </div>

        {/* Quick Snap Buttons */}
        <div className="flex items-center justify-between pt-1 text-[11px] font-mono text-zinc-500">
          <button
            onClick={() => setCrossfadePosition(-1.0)}
            className="hover:text-indigo-400 transition-colors cursor-pointer"
          >
            Full Deck A
          </button>
          <button
            onClick={() => setCrossfadePosition(0.0)}
            className="hover:text-white transition-colors cursor-pointer"
          >
            Center (50/50)
          </button>
          <button
            onClick={() => setCrossfadePosition(1.0)}
            className="hover:text-cyan-400 transition-colors cursor-pointer"
          >
            Full Deck B
          </button>
        </div>
      </div>
    </div>
  );
}

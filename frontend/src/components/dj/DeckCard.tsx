/**
 * AutoMix AI — Deck Component (Deck A / Deck B)
 *
 * Provides vinyl turntable visualization, 3-band EQ controls,
 * pitch / tempo fader, BPM synchronization, and transport controls.
 */

import { useState } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  Zap,
  Disc,
  VolumeX,
  Music,
} from 'lucide-react';
import { usePlayerStore, type DeckState } from '../../stores/usePlayerStore';
import { useLibraryStore } from '../../stores/useLibraryStore';

interface DeckCardProps {
  deckId: 'A' | 'B';
  deckState: DeckState;
  oppositeBpm?: number | null;
}

export function DeckCard({ deckId, deckState, oppositeBpm }: DeckCardProps) {
  const {
    deckTogglePlay,
    deckCue,
    setDeckEQ,
    killBass,
    resetDeckEQ,
    setDeckPlaybackRate,
    syncDeckBpm,
    loadTrackToDeck,
  } = usePlayerStore();

  const tracks = useLibraryStore((s) => s.tracks);
  const [showTrackSelect, setShowTrackSelect] = useState(false);

  const isDeckA = deckId === 'A';
  const effectiveBpm = deckState.track?.bpm
    ? Math.round(deckState.track.bpm * deckState.playbackRate)
    : null;

  const pitchPercent = Math.round((deckState.playbackRate - 1.0) * 100);

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <div
      className={`glass rounded-2xl p-5 border transition-all ${
        deckState.isPlaying
          ? isDeckA
            ? 'border-indigo-500/40 shadow-lg shadow-indigo-500/10'
            : 'border-cyan-500/40 shadow-lg shadow-cyan-500/10'
          : 'border-white/5'
      }`}
    >
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-white/5">
        <div className="flex items-center gap-3">
          <span
            className={`w-8 h-8 rounded-xl font-bold flex items-center justify-center text-sm shadow-md ${
              isDeckA
                ? 'bg-gradient-to-br from-indigo-500 to-purple-600 text-white shadow-indigo-500/20'
                : 'bg-gradient-to-br from-cyan-500 to-blue-600 text-white shadow-cyan-500/20'
            }`}
          >
            {deckId}
          </span>
          <div className="min-w-0">
            <h3 className="text-sm font-bold truncate max-w-[180px]">
              {deckState.track?.title || `Deck ${deckId} (Empty)`}
            </h3>
            <p className="text-xs text-zinc-500 truncate max-w-[180px]">
              {deckState.track?.artist || 'Select a track to load'}
            </p>
          </div>
        </div>

        {/* Load track button */}
        <button
          onClick={() => setShowTrackSelect((v) => !v)}
          className="text-xs px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-zinc-300 transition-colors cursor-pointer border border-white/10"
        >
          {deckState.track ? 'Eject / Load' : 'Load Track'}
        </button>
      </div>

      {/* Track Selection Dropdown */}
      {showTrackSelect && (
        <div className="mt-3 p-2 bg-[#181824] border border-white/10 rounded-xl shadow-xl max-h-48 overflow-y-auto space-y-1">
          <p className="text-[10px] uppercase font-semibold text-zinc-400 px-2 py-1">
            Load into Deck {deckId}
          </p>
          {tracks.length === 0 ? (
            <p className="text-zinc-500 text-xs px-2 py-3 text-center">
              No tracks in library
            </p>
          ) : (
            tracks.map((t) => (
              <button
                key={t.id}
                onClick={() => {
                  void loadTrackToDeck(deckId, t);
                  setShowTrackSelect(false);
                }}
                className="w-full flex items-center justify-between px-2 py-1.5 rounded-lg hover:bg-white/10 text-left text-xs text-zinc-300 hover:text-white transition-colors cursor-pointer"
              >
                <span className="truncate flex items-center gap-2">
                  <Music size={12} className="text-zinc-500 shrink-0" />
                  {t.title}
                </span>
                {t.bpm && (
                  <span className="text-[10px] font-mono text-indigo-400 shrink-0">
                    {Math.round(t.bpm)} BPM
                  </span>
                )}
              </button>
            ))
          )}
        </div>
      )}

      {/* Center Platter & Visualizer */}
      <div className="my-5 flex flex-col items-center justify-center">
        {/* Animated Vinyl Platter */}
        <div className="relative w-36 h-36 rounded-full bg-gradient-to-br from-[#181824] to-[#0d0d14] border-4 border-[#252538] flex items-center justify-center shadow-inner group">
          {/* Vinyl grooves */}
          <div className="absolute inset-2 rounded-full border border-white/5 pointer-events-none" />
          <div className="absolute inset-5 rounded-full border border-white/5 pointer-events-none" />
          <div className="absolute inset-8 rounded-full border border-white/5 pointer-events-none" />

          {/* Center label */}
          <div
            className={`w-14 h-14 rounded-full flex items-center justify-center shadow-lg transition-transform ${
              deckState.isPlaying ? 'animate-spin' : ''
            }`}
            style={{ animationDuration: '2.5s' }}
          >
            <Disc
              size={36}
              className={isDeckA ? 'text-indigo-400' : 'text-cyan-400'}
            />
          </div>
        </div>

        {/* Timers & BPM */}
        <div className="mt-3 flex items-center justify-between w-full px-2 text-xs font-mono">
          <span className="text-zinc-400">
            {formatTime(deckState.currentTime)} / {formatTime(deckState.duration)}
          </span>

          {effectiveBpm ? (
            <div className="flex items-center gap-1.5">
              <span className={`px-2 py-0.5 rounded font-bold ${
                isDeckA ? 'bg-indigo-500/20 text-indigo-300' : 'bg-cyan-500/20 text-cyan-300'
              }`}>
                {effectiveBpm} BPM
              </span>
              {deckState.track?.musicalKey && (
                <span className="px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-300 text-[10px]">
                  {deckState.track.musicalKey}
                </span>
              )}
            </div>
          ) : (
            <span className="text-zinc-600">— BPM</span>
          )}
        </div>
      </div>

      {/* Transport Controls */}
      <div className="flex items-center justify-center gap-3 py-2 border-y border-white/5">
        <button
          onClick={() => deckCue(deckId)}
          className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-bold font-mono tracking-wider text-zinc-300 hover:text-white transition-colors cursor-pointer border border-white/10"
        >
          CUE
        </button>

        <button
          onClick={() => void deckTogglePlay(deckId)}
          className={`w-12 h-12 rounded-2xl flex items-center justify-center text-white transition-all cursor-pointer shadow-lg ${
            isDeckA
              ? 'gradient-accent shadow-indigo-500/30 hover:opacity-90'
              : 'bg-gradient-to-r from-cyan-500 to-blue-600 shadow-cyan-500/30 hover:opacity-90'
          }`}
        >
          {deckState.isPlaying ? (
            <Pause size={20} />
          ) : (
            <Play size={20} className="ml-0.5" />
          )}
        </button>

        {oppositeBpm && deckState.track?.bpm && (
          <button
            onClick={() => syncDeckBpm(deckId, oppositeBpm)}
            className="px-3 py-2 rounded-xl bg-white/5 hover:bg-indigo-500/20 text-xs font-bold font-mono text-zinc-300 hover:text-indigo-300 flex items-center gap-1 transition-colors cursor-pointer border border-white/10"
            title={`Sync to ${oppositeBpm} BPM`}
          >
            <Zap size={13} className="text-indigo-400" />
            SYNC
          </button>
        )}
      </div>

      {/* Pitch & Tempo Fader */}
      <div className="mt-4 pt-2">
        <div className="flex items-center justify-between text-xs text-zinc-400 mb-1">
          <span className="text-[10px] uppercase font-semibold">Pitch / Tempo</span>
          <div className="flex items-center gap-2">
            <span className="font-mono text-zinc-300 font-semibold">
              {pitchPercent > 0 ? `+${pitchPercent}%` : `${pitchPercent}%`}
            </span>
            {pitchPercent !== 0 && (
              <button
                onClick={() => setDeckPlaybackRate(deckId, 1.0)}
                className="text-[10px] text-zinc-500 hover:text-zinc-300"
                title="Reset pitch"
              >
                Reset
              </button>
            )}
          </div>
        </div>
        <input
          type="range"
          min={0.92}
          max={1.08}
          step={0.005}
          value={deckState.playbackRate}
          onChange={(e) => setDeckPlaybackRate(deckId, Number(e.target.value))}
          className="w-full h-1.5 bg-white/10 rounded-full appearance-none cursor-pointer accent-indigo-500"
        />
      </div>

      {/* 3-Band Equalizer */}
      <div className="mt-5 pt-3 border-t border-white/5">
        <div className="flex items-center justify-between mb-3">
          <span className="text-[10px] uppercase font-semibold text-zinc-400">
            3-Band Equalizer
          </span>
          <button
            onClick={() => resetDeckEQ(deckId)}
            className="text-[10px] text-zinc-500 hover:text-zinc-300 flex items-center gap-1"
          >
            <RotateCcw size={10} /> Reset
          </button>
        </div>

        <div className="grid grid-cols-3 gap-3 text-center">
          {/* HIGH */}
          <div className="space-y-1">
            <span className="text-[10px] font-semibold text-zinc-400 block">HIGH</span>
            <input
              type="range"
              min={-40}
              max={12}
              value={deckState.eq.high}
              onChange={(e) => setDeckEQ(deckId, 'high', Number(e.target.value))}
              className="w-full h-1.5 bg-white/10 rounded-full appearance-none cursor-pointer accent-purple-400"
            />
            <span className="text-[10px] font-mono text-zinc-500 block">
              {Math.round(deckState.eq.high)} dB
            </span>
          </div>

          {/* MID */}
          <div className="space-y-1">
            <span className="text-[10px] font-semibold text-zinc-400 block">MID</span>
            <input
              type="range"
              min={-40}
              max={12}
              value={deckState.eq.mid}
              onChange={(e) => setDeckEQ(deckId, 'mid', Number(e.target.value))}
              className="w-full h-1.5 bg-white/10 rounded-full appearance-none cursor-pointer accent-indigo-400"
            />
            <span className="text-[10px] font-mono text-zinc-500 block">
              {Math.round(deckState.eq.mid)} dB
            </span>
          </div>

          {/* LOW / BASS */}
          <div className="space-y-1">
            <span className="text-[10px] font-semibold text-zinc-400 block">LOW</span>
            <input
              type="range"
              min={-40}
              max={12}
              value={deckState.eq.low}
              onChange={(e) => setDeckEQ(deckId, 'low', Number(e.target.value))}
              className="w-full h-1.5 bg-white/10 rounded-full appearance-none cursor-pointer accent-cyan-400"
            />
            <span className="text-[10px] font-mono text-zinc-500 block">
              {Math.round(deckState.eq.low)} dB
            </span>
          </div>
        </div>

        {/* Kill Bass Button */}
        <button
          onClick={() => killBass(deckId)}
          className={`w-full mt-3 py-1.5 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer border ${
            deckState.eq.low <= -35
              ? 'bg-red-500/20 text-red-400 border-red-500/30'
              : 'bg-white/5 text-zinc-400 hover:text-white border-white/10'
          }`}
        >
          <VolumeX size={13} />
          {deckState.eq.low <= -35 ? 'BASS KILLED' : 'KILL BASS'}
        </button>
      </div>
    </div>
  );
}

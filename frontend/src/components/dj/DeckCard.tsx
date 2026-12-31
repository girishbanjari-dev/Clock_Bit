/**
 * AutoMix AI — Deck Component (Deck A / Deck B)
 *
 * Platter, transport, tempo and 3-band EQ for one deck.
 */

import { useMemo, useState } from 'react';
import { Pause, Play, RotateCcw, Zap } from 'lucide-react';
import { useVisibleRows } from '../../hooks/useVisibleRows';
import { selectDecks, usePlayerStore } from '../../stores/usePlayerStore';
import { searchTracks, useLibraryStore } from '../../stores/useLibraryStore';
import { formatTime } from '../../utils/format';
import { Button } from '../common/Button';
import { Modal } from '../common/Modal';
import { Slider } from '../common/Slider';
import { TEXT_INPUT } from '../common/styles';
import { TrackArt } from '../common/TrackArt';
import { TrackBadges } from '../common/TrackBadges';
import { DECK_ACCENTS } from './accents';

const BASS_KILL_DB = -40;
const BANDS = [
  { key: 'high', label: 'High' },
  { key: 'mid', label: 'Mid' },
  { key: 'low', label: 'Low' },
] as const;

function TrackPicker({ deckId, onClose }: { deckId: 'A' | 'B'; onClose: () => void }) {
  const tracks = useLibraryStore((s) => s.tracks);
  const loadTrackToDeck = usePlayerStore((s) => s.loadTrackToDeck);
  const [query, setQuery] = useState('');
  const results = useMemo(() => searchTracks(tracks, query), [tracks, query]);
  const { listRef, start, end, before, after } = useVisibleRows<HTMLUListElement>(results.length);

  return (
    <Modal open onClose={onClose} title={`Load Deck ${deckId}`}>
      <input
        autoFocus
        aria-label="Search songs"
        placeholder="Search songs"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        className={TEXT_INPUT}
      />
      <div className="mt-3 -mx-2 h-80 overflow-y-auto">
        <ul ref={listRef}>
          {before > 0 && <li aria-hidden style={{ height: before }} />}
          {results.slice(start, end).map((t) => (
            <li key={t.id} data-row>
              <button
                type="button"
                onClick={() => {
                  void loadTrackToDeck(deckId, t);
                  onClose();
                }}
                className="w-full flex items-center gap-3 px-2 py-2 rounded-lg text-left hover:bg-white/[0.07]"
              >
                <TrackArt track={t} className="w-9 h-9" />
                <span className="flex-1 min-w-0">
                  <span className="block text-sm truncate">{t.title}</span>
                  <span className="block text-xs text-zinc-500 truncate">{t.artist}</span>
                </span>
                <TrackBadges bpm={t.bpm} musicalKey={t.musicalKey} />
              </button>
            </li>
          ))}
          {results.length === 0 && <li className="py-10 text-center text-sm text-zinc-500">No songs found</li>}
          {after > 0 && <li aria-hidden style={{ height: after }} />}
        </ul>
      </div>
    </Modal>
  );
}

export function DeckCard({ deckId }: { deckId: 'A' | 'B' }) {
  const deck = usePlayerStore((s) => (deckId === 'A' ? s.deckA : s.deckB));
  const otherTrack = usePlayerStore((s) => (deckId === 'A' ? s.deckB : s.deckA).track);
  const otherRate = usePlayerStore((s) => (deckId === 'A' ? s.deckB : s.deckA).playbackRate);
  const isLive = usePlayerStore((s) => selectDecks(s).outgoing.id === deckId);
  const { deckTogglePlay, deckCue, setDeckEQ, resetDeckEQ, setDeckPlaybackRate, setDeckVolume, syncDeckBpm } =
    usePlayerStore.getState();
  const [picking, setPicking] = useState(false);

  const { track, playbackRate, eq, volume } = deck;
  const accent = DECK_ACCENTS[deckId];
  const tempoPercent = (playbackRate - 1) * 100;
  const otherBpm = otherTrack?.bpm ? otherTrack.bpm * otherRate : null;
  const bassKilled = eq.low <= BASS_KILL_DB;
  const progress = deck.duration > 0 ? deck.currentTime / deck.duration : 0;

  return (
    <section aria-label={`Deck ${deckId}`} className="glass rounded-2xl p-5">
      <header className="flex items-center gap-3">
        <span
          className="w-9 h-9 shrink-0 rounded-lg flex items-center justify-center font-semibold text-[#0a0a0f]"
          style={{ background: accent }}
        >
          {deckId}
        </span>
        <div className="flex-1 min-w-0">
          <h2 className="text-sm font-semibold truncate">{track?.title ?? 'Empty deck'}</h2>
          <p className="text-xs text-zinc-500 truncate">
            {track ? `${isLive ? 'Current' : 'Up next'} · ${track.artist || 'Unknown Artist'}` : 'Load a song to begin'}
          </p>
        </div>
        <Button size="sm" variant="secondary" onClick={() => setPicking(true)}>
          Load
        </Button>
      </header>

      {/* Platter: the ring shows how far through the song it is */}
      <div className="my-5 flex justify-center">
        <div
          className="w-32 h-32 rounded-full p-1.5"
          style={{ background: `conic-gradient(${accent} ${progress * 360}deg, rgba(255,255,255,0.1) 0)` }}
        >
          <div
            className="w-full h-full rounded-full flex items-center justify-center animate-spin border-4 border-[#12121b]"
            style={{
              background: 'repeating-radial-gradient(circle, #17171f 0 3px, #0d0d13 3px 6px)',
              animationDuration: '3s',
              animationPlayState: deck.isPlaying ? 'running' : 'paused',
            }}
          >
            <TrackArt track={track} className="w-14 h-14 rounded-full!" />
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between h-6 text-xs text-zinc-400 tabular-nums">
        <span>
          {formatTime(deck.currentTime)} / {formatTime(deck.duration)}
        </span>
        <TrackBadges bpm={track?.bpm ? track.bpm * playbackRate : null} musicalKey={track?.musicalKey} />
      </div>

      <div className="mt-4 grid grid-cols-3 items-center">
        <Button variant="secondary" disabled={!track} onClick={() => deckCue(deckId)} className="justify-self-start">
          Cue
        </Button>
        <button
          type="button"
          disabled={!track}
          onClick={() => void deckTogglePlay(deckId)}
          aria-label={`${deck.isPlaying ? 'Pause' : 'Play'} deck ${deckId}`}
          className="justify-self-center w-12 h-12 rounded-full flex items-center justify-center text-[#0a0a0f] hover:brightness-110 disabled:opacity-40"
          style={{ background: accent }}
        >
          {deck.isPlaying ? (
            <Pause size={20} fill="currentColor" />
          ) : (
            <Play size={20} fill="currentColor" className="ml-0.5" />
          )}
        </button>
        <Button
          variant="secondary"
          disabled={!track?.bpm || !otherBpm}
          onClick={() => otherBpm && syncDeckBpm(deckId, otherBpm)}
          title={otherBpm ? `Match the other deck at ${Math.round(otherBpm)} BPM` : undefined}
          className="justify-self-end"
        >
          <Zap size={14} />
          Sync
        </Button>
      </div>

      <div className="mt-6">
        <div className="flex items-center justify-between h-5 text-xs">
          <span className="text-zinc-400">Tempo</span>
          <span className="flex items-center gap-2 tabular-nums">
            {Math.abs(tempoPercent) >= 0.05 && (
              <button
                type="button"
                onClick={() => setDeckPlaybackRate(deckId, 1)}
                className="text-zinc-500 hover:text-white"
              >
                Reset
              </button>
            )}
            {tempoPercent > 0 ? '+' : ''}
            {tempoPercent.toFixed(1)}%
          </span>
        </div>
        {/* Spans everything Sync can set */}
        <Slider
          label={`Deck ${deckId} tempo`}
          min={0.7}
          max={1.3}
          step={0.005}
          value={playbackRate}
          onChange={(rate) => setDeckPlaybackRate(deckId, rate)}
          color={accent}
          className="w-full"
        />
      </div>

      <div className="mt-4">
        <div className="flex items-center justify-between h-5 text-xs">
          <span className="text-zinc-400">Volume</span>
          <span className="tabular-nums">{Math.round(volume * 100)}%</span>
        </div>
        <Slider
          label={`Deck ${deckId} volume`}
          min={0}
          max={1}
          step={0.01}
          value={volume}
          onChange={(value) => setDeckVolume(deckId, value)}
          color={accent}
          className="w-full"
        />
      </div>

      <div className="mt-5 pt-5 border-t border-white/[0.06]">
        <div className="mb-2 flex items-center justify-between text-xs">
          <span className="text-zinc-400">Equalizer</span>
          <button
            type="button"
            onClick={() => resetDeckEQ(deckId)}
            className="inline-flex items-center gap-1 text-zinc-500 hover:text-white"
          >
            <RotateCcw size={12} />
            Reset
          </button>
        </div>
        {BANDS.map(({ key, label }) => (
          <div key={key} className="flex items-center gap-3 text-xs">
            <span className="w-8 text-zinc-300">{label}</span>
            <Slider
              label={`Deck ${deckId} ${label.toLowerCase()}`}
              min={BASS_KILL_DB}
              max={12}
              value={eq[key]}
              onChange={(value) => setDeckEQ(deckId, key, value)}
              color={accent}
              className="flex-1 min-w-0"
            />
            <span className="w-11 text-right text-zinc-500 tabular-nums">{Math.round(eq[key])} dB</span>
          </div>
        ))}
        <Button
          size="sm"
          variant={bassKilled ? 'danger' : 'secondary'}
          aria-pressed={bassKilled}
          onClick={() => setDeckEQ(deckId, 'low', bassKilled ? 0 : BASS_KILL_DB)}
          className="mt-3 w-full"
        >
          {bassKilled ? 'Restore bass' : 'Cut bass'}
        </Button>
      </div>

      {picking && <TrackPicker deckId={deckId} onClose={() => setPicking(false)} />}
    </section>
  );
}

/**
 * AutoMix AI — Deck Lane
 *
 * One song in the mix view: a close-up that scrolls past the playhead, and the
 * whole song below it to seek in.
 */

import { useEffect, useRef, useState } from 'react';
import { audioEngine } from '../../audio/AudioEngine';
import { useDeckView } from '../../hooks/useDeckView';
import { usePlayerStore } from '../../stores/usePlayerStore';
import type { DeckView } from '../../types';
import { drawOverview, drawScrolling, type Marker } from '../../utils/drawWaveform';
import { formatTime } from '../../utils/format';
import { DECK_ACCENTS } from './accents';

const PIXELS_PER_SECOND = 90;
const KEY_STEP_SECONDS = 5;

const SECTION_COLORS: Record<string, string> = {
  Chorus: 'bg-violet-400',
  Drop: 'bg-fuchsia-400',
  Verse: 'bg-sky-400/80',
  'Build-up': 'bg-amber-400/80',
  Breakdown: 'bg-teal-400/70',
  Instrumental: 'bg-teal-400/70',
};

interface LaneProps {
  deckId: 'A' | 'B';
  marker?: Marker;
}

function CloseUp({ deckId, view, marker }: LaneProps & { view: DeckView | null }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Drawn on every frame, but only when something moved
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !view) return;
    const accent = DECK_ACCENTS[deckId];
    const deck = audioEngine.getDeck(deckId);
    let frame = 0;
    let drawn = '';
    const draw = () => {
      frame = requestAnimationFrame(draw);
      const time = deck.currentTime;
      const rate = deck.playbackRate;
      const state = `${time}|${rate}|${canvas.clientWidth}|${window.devicePixelRatio}`;
      if (state === drawn) return;
      drawn = state;
      drawScrolling(canvas, { view, accent, time, rate, pixelsPerSecond: PIXELS_PER_SECOND, marker });
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, [deckId, view, marker]);

  return (
    <div className="relative h-20 sm:h-24 bg-black/40">
      <canvas ref={canvasRef} aria-hidden className="absolute inset-0 w-full h-full" />
      <div className="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-red-400" />
    </div>
  );
}

function Overview({ deckId, view, marker }: LaneProps & { view: DeckView | null }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const time = usePlayerStore((s) => (deckId === 'A' ? s.deckA : s.deckB).currentTime);
  const duration = usePlayerStore((s) => (deckId === 'A' ? s.deckA : s.deckB).duration);
  const seekDeck = usePlayerStore((s) => s.seekDeck);
  const [dragRatio, setDragRatio] = useState<number | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !view) return;
    const draw = () => drawOverview(canvas, view, DECK_ACCENTS[deckId]);
    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [deckId, view]);

  const enabled = duration > 0;
  const ratio = dragRatio ?? (enabled ? Math.min(1, time / duration) : 0);
  const share = (seconds: number) => `${Math.min(100, (seconds / duration) * 100)}%`;
  const ratioAt = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    const targets: Record<string, number> = {
      ArrowRight: time + KEY_STEP_SECONDS,
      ArrowLeft: time - KEY_STEP_SECONDS,
      Home: 0,
    };
    if (!enabled || !(e.key in targets)) return;
    e.preventDefault();
    e.stopPropagation();
    seekDeck(deckId, Math.max(0, Math.min(duration, targets[e.key])));
  };

  return (
    <div
      role="slider"
      tabIndex={enabled ? 0 : -1}
      aria-label={`Deck ${deckId} position`}
      aria-disabled={!enabled}
      aria-valuemin={0}
      aria-valuemax={Math.round(duration)}
      aria-valuenow={Math.round(ratio * duration)}
      aria-valuetext={`${formatTime(ratio * duration)} of ${formatTime(duration)}`}
      onKeyDown={handleKeyDown}
      onPointerDown={(e) => {
        if (!enabled) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        setDragRatio(ratioAt(e));
      }}
      onPointerMove={(e) => dragRatio !== null && setDragRatio(ratioAt(e))}
      onPointerUp={(e) => {
        if (dragRatio === null) return;
        seekDeck(deckId, ratioAt(e) * duration);
        setDragRatio(null);
      }}
      onPointerCancel={() => setDragRatio(null)}
      className={`relative pt-1 bg-black/25 touch-none ${enabled ? 'cursor-pointer' : ''}`}
    >
      <canvas ref={canvasRef} aria-hidden className="block w-full h-9 opacity-80" />
      <div className="relative h-1.5">
        {enabled &&
          view?.sections.map((section) => (
            <span
              key={section.start}
              title={`${section.label}, ${formatTime(section.start)} to ${formatTime(section.end)}`}
              className={`absolute inset-y-0 border-r border-[#0a0a0f] ${SECTION_COLORS[section.label] ?? 'bg-white/25'}`}
              style={{ left: share(section.start), width: share(section.end - section.start) }}
            />
          ))}
      </div>
      {enabled && (
        <>
          <span className="absolute inset-y-0 left-0 bg-black/50 pointer-events-none" style={{ width: `${ratio * 100}%` }} />
          {marker && (
            <span
              className="absolute inset-y-0 w-0.5 bg-amber-400 pointer-events-none"
              style={{ left: share(marker.time) }}
            />
          )}
          <span
            className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-white pointer-events-none"
            style={{ left: `${ratio * 100}%` }}
          />
        </>
      )}
    </div>
  );
}

export function DeckLane({ deckId, marker }: LaneProps) {
  const track = usePlayerStore((s) => (deckId === 'A' ? s.deckA : s.deckB).track);
  const time = usePlayerStore((s) => Math.floor((deckId === 'A' ? s.deckA : s.deckB).currentTime));
  const duration = usePlayerStore((s) => (deckId === 'A' ? s.deckA : s.deckB).duration);
  const view = useDeckView(track?.id);
  const section = view?.sections.find((s) => time >= Math.floor(s.start) && time < s.end)?.label;

  return (
    <div>
      <div className="flex items-center gap-2 px-3 py-1.5 text-xs">
        <span
          className="w-5 h-5 shrink-0 rounded flex items-center justify-center text-[11px] font-semibold text-[#0a0a0f]"
          style={{ background: DECK_ACCENTS[deckId] }}
        >
          {deckId}
        </span>
        <span className="font-medium truncate">{track?.title ?? 'Empty deck'}</span>
        <span className="text-zinc-500 truncate hidden sm:inline">{track?.artist}</span>
        {track && (
          <span className="ml-auto shrink-0 flex items-center gap-3 text-zinc-400 tabular-nums">
            {section && (
              <span className="flex items-center gap-1.5">
                <span className={`w-2 h-2 rounded-full ${SECTION_COLORS[section] ?? 'bg-white/25'}`} />
                {section}
              </span>
            )}
            {formatTime(time)} / {formatTime(duration)}
          </span>
        )}
      </div>
      <CloseUp deckId={deckId} view={view} marker={marker} />
      <Overview deckId={deckId} view={view} marker={marker} />
    </div>
  );
}

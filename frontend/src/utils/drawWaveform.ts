/** Canvas drawing for the deck waveforms. */

import type { BeatGrid, DeckView } from '../types';

export interface Marker {
  time: number;
  label: string;
}

/** How tall each band is drawn, as a share of the lane. */
const BAND_HEIGHT = { low: 0.95, mid: 0.68, high: 0.4 } as const;
const MARKER_COLOR = '#fbbf24';
const LABEL_FONT = '500 11px "Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif';

export const bandColors = (accent: string) => ({ low: accent, mid: `${accent}99`, high: '#ffffffd9' }) as const;

/** Match the canvas to its size on screen. @returns its size in CSS pixels. */
export function fitCanvas(canvas: HTMLCanvasElement): { width: number; height: number } {
  const { clientWidth: width, clientHeight: height } = canvas;
  const ratio = window.devicePixelRatio || 1;
  const [w, h] = [Math.round(width * ratio), Math.round(height * ratio)];
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  canvas.getContext('2d')?.setTransform(ratio, 0, 0, ratio, 0, 0);
  return { width, height };
}

/** Beat times between two moments, and whether each one opens a bar. */
export function beatsBetween(grids: BeatGrid[], from: number, to: number): { time: number; downbeat: boolean }[] {
  const beats: { time: number; downbeat: boolean }[] = [];
  for (const grid of grids) {
    const period = 60 / grid.bpm;
    const start = Math.max(from, grid.start);
    const end = Math.min(to, grid.end);
    for (let n = Math.ceil((start - grid.downbeat) / period - 1e-6); grid.downbeat + n * period <= end; n++) {
      beats.push({ time: grid.downbeat + n * period, downbeat: n % 4 === 0 });
    }
  }
  return beats;
}

/** One filled, mirrored shape per band, bass at the back. */
function drawBands(
  ctx: CanvasRenderingContext2D,
  view: DeckView,
  accent: string,
  height: number,
  points: { x: number; from: number; to: number }[]
): void {
  const middle = height / 2;
  const colors = bandColors(accent);
  for (const band of ['low', 'mid', 'high'] as const) {
    const levels = view[band];
    const tops = points.map(({ from, to }) => {
      let peak = 0;
      for (let i = Math.max(0, from); i < Math.min(levels.length, to); i++) peak = Math.max(peak, levels[i]);
      return Math.max(0.5, (peak / 255) * BAND_HEIGHT[band] * middle);
    });
    ctx.beginPath();
    points.forEach(({ x }, i) => ctx.lineTo(x, middle - tops[i]));
    for (let i = points.length - 1; i >= 0; i--) ctx.lineTo(points[i].x, middle + tops[i]);
    ctx.closePath();
    ctx.fillStyle = colors[band];
    ctx.fill();
  }
}

export interface ScrollingLane {
  view: DeckView;
  accent: string;
  /** Position in the song, drawn at the centre. */
  time: number;
  /** Playback speed; time is drawn as heard, so matched beats sit above each other. */
  rate: number;
  pixelsPerSecond: number;
  marker?: Marker;
}

/** A few seconds of the song around the current position. */
export function drawScrolling(canvas: HTMLCanvasElement, lane: ScrollingLane): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const { width, height } = fitCanvas(canvas);
  ctx.clearRect(0, 0, width, height);

  const { view, time, accent, marker } = lane;
  const scale = lane.pixelsPerSecond / lane.rate;
  const x = (t: number) => width / 2 + (t - time) * scale;
  const from = time - width / 2 / scale;
  const to = time + width / 2 / scale;
  const end = view.low.length / view.pointsPerSecond;

  const first = Math.max(0, Math.floor(from * view.pointsPerSecond) - 1);
  const last = Math.min(view.low.length, Math.ceil(to * view.pointsPerSecond) + 1);
  const points = [];
  for (let i = first; i < last; i++) points.push({ x: x(i / view.pointsPerSecond), from: i, to: i + 1 });
  if (points.length > 1) drawBands(ctx, view, accent, height, points);

  for (const beat of beatsBetween(view.grids, Math.max(0, from), Math.min(end, to))) {
    ctx.fillStyle = beat.downbeat ? '#ffffffcc' : '#ffffff40';
    const length = beat.downbeat ? 12 : 6;
    ctx.fillRect(x(beat.time) - 0.5, 0, beat.downbeat ? 1.5 : 1, length);
    ctx.fillRect(x(beat.time) - 0.5, height - length, beat.downbeat ? 1.5 : 1, length);
  }

  ctx.font = LABEL_FONT;
  ctx.textBaseline = 'top';
  const tag = (at: number, text: string, color: string, top: number) => {
    const left = x(at) + 5;
    ctx.fillStyle = '#0a0a0fd9';
    ctx.fillRect(left - 3, top - 2, ctx.measureText(text).width + 6, 16);
    ctx.fillStyle = color;
    ctx.fillText(text, left, top);
  };
  for (const section of view.sections) {
    if (section.start < from - 2 || section.start > to) continue;
    ctx.fillStyle = '#ffffff33';
    ctx.fillRect(x(section.start), 0, 1, height);
    tag(section.start, section.label, '#d4d4d8', 16);
  }
  if (marker && marker.time > from - 2 && marker.time < to) {
    ctx.fillStyle = MARKER_COLOR;
    ctx.fillRect(x(marker.time) - 1, 0, 2, height);
    tag(marker.time, marker.label, MARKER_COLOR, height - 30);
  }
}

/** The whole song, squeezed into the width. */
export function drawOverview(canvas: HTMLCanvasElement, view: DeckView, accent: string): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const { width, height } = fitCanvas(canvas);
  ctx.clearRect(0, 0, width, height);
  const count = view.low.length;
  if (count === 0 || width === 0) return;
  const columns = Math.ceil(width / 2);
  const points = Array.from({ length: columns }, (_, i) => ({
    x: (i / (columns - 1)) * width,
    from: Math.floor((i / columns) * count),
    to: Math.ceil(((i + 1) / columns) * count),
  }));
  drawBands(ctx, view, accent, height, points);
}

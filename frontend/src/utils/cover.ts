/** Album covers, and the colour of the interface that comes from them. */

import type { Track } from '../types';

type Song = Pick<Track, 'title'> & Partial<Pick<Track, 'id' | 'album' | 'coverColor' | 'fileHash'>>;

/** The address of a song's cover, or null if its file has none. */
export function coverUrl(track: Song, size: 'small' | 'large'): string | null {
  if (!track.id || !track.coverColor) return null;
  // The hash keeps a cover from being reused for another song that gets the same ID
  return `/api/tracks/${track.id}/cover?size=${size}&v=${track.fileHash?.slice(0, 12) ?? ''}`;
}

/** A hue for songs without a cover; songs from one album share it. */
export function generatedHue(track: Song): number {
  const known = track.album && track.album !== 'Unknown Album' ? track.album : track.title;
  let hash = 0;
  for (const char of known) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  // Stirred, as similar titles would otherwise get similar hues
  hash = Math.imul(hash ^ (hash >>> 15), 0x85ebca6b) >>> 0;
  return (hash ^ (hash >>> 13)) % 360;
}

/** Cover art for songs that have none. */
export function generatedArt(track: Song): string {
  const hue = generatedHue(track);
  return [
    `radial-gradient(circle at 22% 18%, hsl(${hue + 42} 78% 66%) 0%, transparent 52%)`,
    `radial-gradient(circle at 88% 84%, hsl(${hue - 38} 72% 34%) 0%, transparent 60%)`,
    `linear-gradient(150deg, hsl(${hue} 66% 50%), hsl(${hue + 18} 62% 28%))`,
  ].join(', ');
}

export interface Tint {
  hue: number;
  chroma: number;
}

/** What the interface looks like while nothing has been played. */
export const DEFAULT_TINT: Tint = { hue: 285, chroma: 0.13 };
const MAX_CHROMA = 0.16;

const linear = (channel: number) => (channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);

/** Hue and colourfulness of a #rrggbb colour as the eye sees them (OKLCH). */
export function tintOf(color: string): Tint {
  const [r, g, b] = [1, 3, 5].map((i) => linear(parseInt(color.slice(i, i + 2), 16) / 255));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459085 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return {
    hue: ((Math.atan2(bb, a) * 180) / Math.PI + 360) % 360,
    chroma: Math.min(MAX_CHROMA, Math.hypot(a, bb)),
  };
}

export const trackTint = (track: Song): Tint =>
  track.coverColor ? tintOf(track.coverColor) : { hue: (generatedHue(track) + 28) % 360, chroma: 0.12 };

/**
 * AutoMix AI — Ambient Light
 *
 * Fills the window with the colours of the song that is playing, and hands its
 * main colour to the rest of the interface.
 */

import { useEffect, useRef, useState } from 'react';
import { usePlayerStore } from '../../stores/usePlayerStore';
import { DEFAULT_TINT, coverUrl, generatedArt, trackTint } from '../../utils/cover';

/** Long enough for the CSS fade of a new picture. */
const FADE_MS = 1400;
const NOTHING_PLAYING =
  'radial-gradient(circle at 18% 12%, #5b3fa8 0%, transparent 55%), radial-gradient(circle at 85% 90%, #123c63 0%, transparent 60%), linear-gradient(#1d1630, #1d1630)';

export function Ambient() {
  const track = usePlayerStore((s) => s.currentTrack);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const cover = track && coverUrl(track, 'small');
  const picture = track ? (cover ? `url("${cover}")` : generatedArt(track)) : NOTHING_PLAYING;
  const [layers, setLayers] = useState([picture]);
  const hue = useRef(DEFAULT_TINT.hue);

  // The old picture stays below until the new one has faded in
  if (layers[layers.length - 1] !== picture) setLayers([...layers.slice(-1), picture]);
  useEffect(() => {
    if (layers.length < 2) return;
    const timer = setTimeout(() => setLayers((l) => l.slice(-1)), FADE_MS);
    return () => clearTimeout(timer);
  }, [layers]);

  useEffect(() => {
    const tint = track ? trackTint(track) : DEFAULT_TINT;
    // The short way round the colour wheel, or the transition runs through every colour
    const turn = ((tint.hue - hue.current + 540) % 360) - 180;
    hue.current += turn;
    const { style } = document.documentElement;
    style.setProperty('--tint-hue', String(hue.current));
    style.setProperty('--tint-chroma', String(tint.chroma));
  }, [track]);

  return (
    <div aria-hidden className={`ambient ${isPlaying ? '' : 'ambient-still'}`}>
      {layers.map((image) => (
        <div key={image} className="ambient-picture" style={{ backgroundImage: image }} />
      ))}
    </div>
  );
}

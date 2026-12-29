import { useEffect } from 'react';
import { usePlayerStore } from '../stores/usePlayerStore';

const SEEK_STEP_SECONDS = 5;

/** Keys that belong to the focused control rather than to the player. */
function isControl(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    target.closest('input, textarea, select, button, a, dialog, [role="slider"]') !== null
  );
}

/** Space, arrow keys and M in the page, plus the system's media keys. */
export function usePlaybackShortcuts() {
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const isPlaying = usePlayerStore((s) => s.isPlaying);

  useEffect(() => {
    let volumeBeforeMute = 0.75;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || isControl(e.target)) return;
      const player = usePlayerStore.getState();
      switch (e.key) {
        case ' ':
          void player.togglePlay();
          break;
        case 'ArrowRight':
          if (e.shiftKey) void player.next();
          else player.seek(Math.min(player.duration, player.currentTime + SEEK_STEP_SECONDS));
          break;
        case 'ArrowLeft':
          if (e.shiftKey) void player.prev();
          else player.seek(Math.max(0, player.currentTime - SEEK_STEP_SECONDS));
          break;
        case 'm':
          if (player.volume > 0) volumeBeforeMute = player.volume;
          player.setVolume(player.volume > 0 ? 0 : volumeBeforeMute);
          break;
        default:
          return;
      }
      e.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (!('mediaSession' in navigator)) return;
    const { togglePlay, pause, next, prev } = usePlayerStore.getState();
    navigator.mediaSession.setActionHandler('play', () => void togglePlay());
    navigator.mediaSession.setActionHandler('pause', pause);
    navigator.mediaSession.setActionHandler('nexttrack', () => void next());
    navigator.mediaSession.setActionHandler('previoustrack', () => void prev());
  }, []);

  useEffect(() => {
    document.title = currentTrack && isPlaying ? `${currentTrack.title} · AutoMix AI` : 'AutoMix AI';
    if (!('mediaSession' in navigator)) return;
    navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
    navigator.mediaSession.metadata = currentTrack
      ? new MediaMetadata({
          title: currentTrack.title,
          artist: currentTrack.artist ?? '',
          album: currentTrack.album ?? '',
        })
      : null;
  }, [currentTrack, isPlaying]);
}

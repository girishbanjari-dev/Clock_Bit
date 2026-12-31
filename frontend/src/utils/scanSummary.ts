import type { MusicFolders } from '../types';
import { plural } from './format.ts';

/** What a search through the music folders is doing, or what the last one found. */
export function scanSummary(scan: MusicFolders['scan']): string | null {
  if (scan.running) {
    return scan.total > 0 ? `Reading song ${Math.min(scan.done + 1, scan.total)} of ${scan.total}` : 'Looking for songs';
  }
  if (scan.total === 0 && scan.unsupported === 0) return null;
  const found = [
    scan.added > 0 && `Added ${plural(scan.added, 'song')}.`,
    scan.linked > 0 && `${plural(scan.linked, 'song')} you already had now ${scan.linked === 1 ? 'plays' : 'play'} from your folder.`,
    scan.unsupported > 0 &&
      `Left out ${plural(scan.unsupported, 'file')} in formats AutoMix can't play, such as M4A. It plays MP3, WAV and FLAC.`,
    scan.too_long > 0 && `Left out ${plural(scan.too_long, 'recording')} longer than 20 minutes.`,
    scan.unreadable > 0 && `${plural(scan.unreadable, 'file')} could not be read.`,
  ].filter(Boolean);
  return found.length > 0 ? found.join(' ') : 'Everything is up to date.';
}

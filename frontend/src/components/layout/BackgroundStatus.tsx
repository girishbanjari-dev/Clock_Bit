/** Shows how far the server has come with analyzing songs, while it is busy. */

import { useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { getBackgroundStatus } from '../../services/api';
import { useLibraryStore } from '../../stores/useLibraryStore';
import type { BackgroundStatus as Status } from '../../types';
import { plural } from '../../utils/format';

const BUSY_POLL_MS = 4000;
const IDLE_POLL_MS = 30000;

const isBusy = (status: Status) => status.analyzing > 0 || status.preparing.total > 0;

export function BackgroundStatus() {
  const [status, setStatus] = useState<Status | null>(null);
  const wasBusy = useRef(false);
  // A song just imported means work has started, so there is no need to wait for the next check
  const songCount = useLibraryStore((s) => s.tracks.length);

  useEffect(() => {
    let timer = 0;
    let stopped = false;
    const check = async () => {
      let busy = false;
      try {
        const current = await getBackgroundStatus();
        if (stopped) return;
        busy = isBusy(current);
        setStatus(current);
        // Tempo, energy and sections have changed
        if (wasBusy.current && !busy) void useLibraryStore.getState().fetchTracks();
        wasBusy.current = busy;
      } catch {
        if (stopped) return;
        setStatus(null);
      }
      timer = window.setTimeout(() => void check(), busy ? BUSY_POLL_MS : IDLE_POLL_MS);
    };
    void check();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [songCount]);

  if (!status || !isBusy(status)) return null;
  const { analyzing, preparing } = status;
  const count = analyzing > 0 ? String(analyzing) : `${preparing.done} of ${preparing.total}`;
  return (
    <p
      role="status"
      title="Songs can be played in the meantime. Mixes get better once this is done."
      className="shrink-0 inline-flex items-center gap-2 text-xs text-zinc-400 tabular-nums"
    >
      <Loader2 size={14} className="animate-spin text-indigo-300" />
      <span className="sm:hidden">{count}</span>
      <span className="hidden sm:inline">
        {analyzing > 0 ? `Analyzing ${plural(analyzing, 'song')}` : `Upgrading songs: ${count}`}
      </span>
    </p>
  );
}

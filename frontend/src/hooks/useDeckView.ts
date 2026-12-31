import { useEffect, useState } from 'react';
import { getDeckView } from '../services/api';
import type { DeckView } from '../types';

/** Enough for both decks and the songs around them. */
const KEEP = 8;
const cache = new Map<number, Promise<DeckView>>();

function request(trackId: number): Promise<DeckView> {
  const known = cache.get(trackId);
  if (known) return known;
  const loading = getDeckView(trackId).then((view) => {
    // Beats and sections follow once the server has analyzed the song
    if (view.sections.length === 0) cache.delete(trackId);
    return view;
  });
  loading.catch(() => cache.delete(trackId));
  cache.set(trackId, loading);
  if (cache.size > KEEP) cache.delete(cache.keys().next().value!);
  return loading;
}

/** The waveform, beats and sections of a song, or null until they have loaded. */
export function useDeckView(trackId: number | undefined): DeckView | null {
  const [view, setView] = useState<DeckView | null>(null);

  useEffect(() => {
    if (!trackId) return;
    let cancelled = false;
    request(trackId)
      .then((loaded) => {
        if (!cancelled) setView(loaded);
      })
      .catch((err) => console.warn('Deck waveform unavailable:', err));
    return () => {
      cancelled = true;
    };
  }, [trackId]);

  return view?.trackId === trackId ? view : null;
}

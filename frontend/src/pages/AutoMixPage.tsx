/** AutoMix AI — DJ Studio: both decks, the mixer, and transition planning. */

import { useEffect } from 'react';
import { DeckCard } from '../components/dj/DeckCard';
import { MixerSection } from '../components/dj/MixerSection';
import { MixView } from '../components/dj/MixView';
import { TrackRecommendationsCard } from '../components/dj/TrackRecommendationsCard';
import { TransitionHistoryCard } from '../components/dj/TransitionHistoryCard';
import { TransitionPlanCard } from '../components/dj/TransitionPlanCard';
import { useLibraryStore } from '../stores/useLibraryStore';
import { usePlayerStore } from '../stores/usePlayerStore';

export function AutoMixPage() {
  const tracks = useLibraryStore((s) => s.tracks);
  const fetchTracks = useLibraryStore((s) => s.fetchTracks);
  const primeDecks = usePlayerStore((s) => s.primeDecks);

  useEffect(() => {
    void fetchTracks();
  }, [fetchTracks]);

  // Opens with the library loaded, unless something is already playing
  useEffect(() => {
    void primeDecks(tracks);
  }, [tracks, primeDecks]);

  return (
    <div className="space-y-5">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight">DJ Studio</h1>
        <p className="mt-1 text-sm text-zinc-500">Mix by hand, or let AutoMix take the crossfader.</p>
      </div>

      <MixView />

      {/* The mixer sits between the decks when there is room, and above them when not */}
      <div className="grid gap-5 items-start md:grid-cols-2 xl:grid-cols-3">
        <div className="md:col-span-2 xl:col-span-1 xl:order-2">
          <MixerSection />
        </div>
        <div className="xl:order-1">
          <DeckCard deckId="A" />
        </div>
        <div className="xl:order-3">
          <DeckCard deckId="B" />
        </div>
      </div>

      <TransitionPlanCard />
      <TrackRecommendationsCard />
      <TransitionHistoryCard />
    </div>
  );
}

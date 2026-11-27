/**
 * AutoMix AI — Dual-Deck DJ Studio Page
 *
 * Professional dual-deck console featuring Deck A and Deck B turntables,
 * 3-band EQs, pitch/tempo control, BPM synchronization, and master Equal-Power crossfader.
 */

import { useEffect } from 'react';
import { Disc3, Layers } from 'lucide-react';
import { usePlayerStore } from '../stores/usePlayerStore';
import { useLibraryStore } from '../stores/useLibraryStore';
import { DeckCard } from '../components/dj/DeckCard';
import { MixerSection } from '../components/dj/MixerSection';
import { TransitionPlanCard } from '../components/dj/TransitionPlanCard';
import { TrackRecommendationsCard } from '../components/dj/TrackRecommendationsCard';
import { TransitionHistoryCard } from '../components/dj/TransitionHistoryCard';

export function AutoMixPage() {
  const { deckA, deckB, loadTrackToDeck } = usePlayerStore();
  const { tracks, fetchTracks } = useLibraryStore();

  useEffect(() => {
    void fetchTracks();
  }, [fetchTracks]);

  // If decks are uninitialized and tracks exist, load track 1 into Deck A and track 2 into Deck B
  useEffect(() => {
    if (tracks.length > 0 && !deckA.track) {
      void loadTrackToDeck('A', tracks[0]);
    }
    if (tracks.length > 1 && !deckB.track) {
      void loadTrackToDeck('B', tracks[1]);
    }
  }, [tracks, deckA.track, deckB.track, loadTrackToDeck]);

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl gradient-accent flex items-center justify-center shadow-lg shadow-indigo-500/20">
            <Disc3 size={22} className="text-white" />
          </div>
          <div>
            <h1 className="text-2xl font-bold gradient-text">DJ Studio &amp; AutoMix</h1>
            <p className="text-zinc-500 text-xs">
              Dual-Deck Web Audio Engine · Equal-Power Crossfading · 3-Band Frequency Equalization
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs text-zinc-400 bg-white/5 px-3 py-1.5 rounded-xl border border-white/5">
          <Layers size={14} className="text-indigo-400" />
          <span>Active Deck: <strong className="text-white">Deck {usePlayerStore.getState().activeDeckId}</strong></span>
        </div>
      </div>

      {/* 3-Column DJ Console Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Deck A */}
        <div className="lg:col-span-4">
          <DeckCard
            deckId="A"
            deckState={deckA}
            oppositeBpm={deckB.track?.bpm}
          />
        </div>

        {/* Center: Master Crossfader & Mixer */}
        <div className="lg:col-span-4">
          <MixerSection />
        </div>

        {/* Right: Deck B */}
        <div className="lg:col-span-4">
          <DeckCard
            deckId="B"
            deckState={deckB}
            oppositeBpm={deckA.track?.bpm}
          />
        </div>
      </div>

      {/* Phase 5, 6 & 7: Intelligent Transitions, Recommendations & History */}
      <div className="space-y-6">
        <TransitionPlanCard />
        <TrackRecommendationsCard />
        <TransitionHistoryCard />
      </div>
    </div>
  );
}

/**
 * AutoMix AI — Smart Next-Track Recommendations Card
 *
 * Ranks tracks from the user's library by harmonic key and BPM compatibility,
 * giving real-time DJ crate recommendations for the next mix.
 */

import { useEffect } from 'react';
import { Sparkles, Plus } from 'lucide-react';
import { usePlayerStore } from '../../stores/usePlayerStore';
import { useLibraryStore } from '../../stores/useLibraryStore';

export function TrackRecommendationsCard() {
  const {
    activeDeckId,
    deckA,
    deckB,
    recommendations,
    fetchRecommendations,
    loadTrackToDeck,
    fetchTransitionPlan,
  } = usePlayerStore();

  const tracks = useLibraryStore((s) => s.tracks);

  const activeTrack = activeDeckId === 'A' ? deckA.track : deckB.track;
  const idleDeckId = activeDeckId === 'A' ? 'B' : 'A';

  useEffect(() => {
    if (activeTrack) {
      void fetchRecommendations();
    }
  }, [activeTrack, fetchRecommendations]);

  const handleLoadTrack = async (trackId: number) => {
    const track = tracks.find((t) => t.id === trackId);
    if (!track) return;

    await loadTrackToDeck(idleDeckId, track);
    void fetchTransitionPlan();
  };

  if (!activeTrack) {
    return null;
  }

  return (
    <div className="glass rounded-2xl p-5 border border-white/5 flex flex-col gap-4">
      {/* Header */}
      <div className="flex items-center justify-between pb-2 border-b border-white/5">
        <div className="flex items-center gap-2">
          <Sparkles size={16} className="text-cyan-400" />
          <h4 className="text-xs font-bold tracking-wider uppercase text-zinc-300">
            Recommended Next Tracks for Deck {idleDeckId}
          </h4>
        </div>
        <span className="text-[10px] text-zinc-500 font-medium">Harmonic & BPM Ranked</span>
      </div>

      {recommendations.length === 0 ? (
        <div className="py-6 text-center text-xs text-zinc-500">
          <p>No other tracks found in library to recommend.</p>
          <p className="text-[10px] text-zinc-600 mt-0.5">Import more songs to unlock smart AI mixing suggestions.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {recommendations.map((rec) => (
            <div
              key={rec.track_id}
              className="p-3 rounded-xl bg-white/5 hover:bg-white/[0.08] border border-white/5 transition-all flex items-center justify-between group"
            >
              <div className="min-w-0 pr-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                      rec.overall_score >= 85
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : rec.overall_score >= 70
                        ? 'bg-amber-500/20 text-amber-300'
                        : 'bg-zinc-500/20 text-zinc-300'
                    }`}
                  >
                    {Math.round(rec.overall_score)}%
                  </span>
                  <h5 className="text-xs font-semibold text-white truncate max-w-[140px]">
                    {rec.title}
                  </h5>
                </div>
                <div className="flex items-center gap-2 text-[10px] text-zinc-400 mt-1">
                  <span className="text-indigo-400 font-medium">
                    {rec.camelot_key || 'Key --'}
                  </span>
                  <span>&bull;</span>
                  <span>{rec.artist || 'Unknown'}</span>
                </div>
              </div>

              <button
                onClick={() => void handleLoadTrack(rec.track_id)}
                title={`Load to Deck ${idleDeckId}`}
                className="p-2 rounded-lg bg-white/5 group-hover:bg-cyan-500 group-hover:text-black text-zinc-400 transition-all cursor-pointer shrink-0"
              >
                <Plus size={14} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

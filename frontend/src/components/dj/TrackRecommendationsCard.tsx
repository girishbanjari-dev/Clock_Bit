/**
 * AutoMix AI — Best Matches
 *
 * Library songs ranked by how well they mix with the current one.
 */

import { ListEnd } from 'lucide-react';
import { trackFromRecommendation, usePlayerStore } from '../../stores/usePlayerStore';
import { scoreTone } from '../../utils/format';
import { IconButton } from '../common/IconButton';
import { TrackArt } from '../common/TrackArt';
import { TrackBadges } from '../common/TrackBadges';

const SHOWN = 9;

export function TrackRecommendationsCard() {
  const recommendations = usePlayerStore((s) => s.recommendations);
  const currentTitle = usePlayerStore((s) => s.currentTrack?.title);
  const insertAsNextTrack = usePlayerStore((s) => s.insertAsNextTrack);

  if (!currentTitle || recommendations.length === 0) return null;

  return (
    <section aria-label="Best matches" className="glass rounded-3xl p-5 sm:p-6">
      <h2 className="font-semibold">Best matches</h2>
      <p className="mt-0.5 mb-4 text-sm text-zinc-400 truncate">Songs that mix well with {currentTitle}</p>
      <ul className="grid grid-cols-1 gap-x-4 gap-y-1 -mx-2 md:grid-cols-2 xl:grid-cols-3">
        {recommendations.slice(0, SHOWN).map((rec) => (
          <li key={rec.track_id} className="flex items-center gap-3 p-2 rounded-xl hover:bg-white/[0.05]">
            <TrackArt track={trackFromRecommendation(rec)} />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium truncate">{rec.title}</p>
              <div className="mt-1 flex items-center gap-1.5">
                <span
                  className={`px-1.5 py-0.5 rounded-md border text-[11px] font-semibold tabular-nums ${scoreTone(rec.overall_score)}`}
                >
                  {Math.round(rec.overall_score)}%
                </span>
                <TrackBadges bpm={rec.bpm} musicalKey={rec.camelot_key} />
              </div>
            </div>
            <IconButton
              label={`Play ${rec.title} next`}
              onClick={() => void insertAsNextTrack(trackFromRecommendation(rec))}
            >
              <ListEnd size={17} />
            </IconButton>
          </li>
        ))}
      </ul>
    </section>
  );
}

import { useCallback, useState } from 'react';
import { ListEnd, ListMusic, Play, RotateCw, Shuffle, Sparkles, X } from 'lucide-react';
import { useVisibleRows } from '../../hooks/useVisibleRows';
import { selectDecks, trackFromRecommendation, usePlayerStore } from '../../stores/usePlayerStore';
import { useUIStore } from '../../stores/useUIStore';
import type { CompatibilityItem } from '../../types';
import { formatDuration, plural, scoreTone } from '../../utils/format';
import { Button } from '../common/Button';
import { Drawer } from '../common/Drawer';
import { EmptyState } from '../common/EmptyState';
import { IconButton } from '../common/IconButton';
import { SegmentedControl } from '../common/SegmentedControl';
import { TrackArt } from '../common/TrackArt';
import { TrackBadges } from '../common/TrackBadges';

type Tab = 'queue' | 'matches';

function MatchBadge({ score }: { score: number }) {
  return (
    <span className={`shrink-0 px-1.5 py-0.5 rounded-md border text-[11px] font-semibold tabular-nums ${scoreTone(score)}`}>
      {Math.round(score)}% match
    </span>
  );
}

function UpNext({ onShowMatches }: { onShowMatches: () => void }) {
  const queue = usePlayerStore((s) => s.queue);
  const queueIndex = usePlayerStore((s) => s.queueIndex);
  const stagedId = usePlayerStore((s) => (s.mode === 'normal' ? null : selectDecks(s).incoming.track?.id));
  const hasTrack = usePlayerStore((s) => s.currentTrack !== null);
  const smart = usePlayerStore((s) => s.shuffleMode === 'smart' || s.shuffleMode === 'ai-dj');
  const { toggleSmartShuffle, reshuffleFromCurrent, playQueueTrack, removeFromQueue } =
    usePlayerStore.getState();

  const upcoming = queue.slice(queueIndex + 1);
  const { listRef, start, end, before, after } = useVisibleRows<HTMLOListElement>(upcoming.length);

  if (upcoming.length === 0) {
    return (
      <EmptyState
        icon={ListMusic}
        title="Nothing up next"
        action={
          hasTrack && (
            <>
              <Button size="sm" onClick={() => void toggleSmartShuffle()}>
                <Shuffle size={14} />
                Fill with Smart Shuffle
              </Button>
              <Button size="sm" variant="secondary" onClick={onShowMatches}>
                Choose a match
              </Button>
            </>
          )
        }
      >
        {hasTrack ? 'Let Smart Shuffle fill the queue, or pick the next song yourself.' : 'Play a song to start a queue.'}
      </EmptyState>
    );
  }

  return (
    <>
      <div className="flex items-center gap-2 px-5 pb-3">
        <Button size="sm" variant={smart ? 'primary' : 'secondary'} aria-pressed={smart} onClick={() => void toggleSmartShuffle()}>
          <Shuffle size={14} />
          Smart Shuffle
        </Button>
        {upcoming.length > 1 && (
          <Button size="sm" variant="ghost" onClick={() => void reshuffleFromCurrent()}>
            <RotateCw size={14} />
            Reorder by match
          </Button>
        )}
      </div>
      <div className="flex-1 overflow-y-auto px-3 pb-4">
        <ol ref={listRef}>
          {before > 0 && <li aria-hidden style={{ height: before }} />}
          {upcoming.slice(start, end).map((track, offset) => {
            const i = start + offset;
            const index = queueIndex + 1 + i;
            return (
              <li
                key={`${track.id}-${index}`}
                data-row
                className="group flex items-center gap-3 px-2 py-2 rounded-xl hover:bg-white/[0.05]"
              >
                <button
                  type="button"
                  aria-label={`Play ${track.title}`}
                  onClick={() => void playQueueTrack(index)}
                  className="relative rounded-lg"
                >
                  <TrackArt track={track} />
                  <span className="absolute inset-0 flex items-center justify-center rounded-lg bg-black/50 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100">
                    <Play size={16} fill="currentColor" />
                  </span>
                </button>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{track.title}</p>
                  <p className="text-xs text-zinc-500 truncate">
                    {i === 0 && track.id === stagedId && <span className="text-cyan-300">Ready to mix · </span>}
                    {track.artist || 'Unknown Artist'}
                  </p>
                </div>
                {track.smartShuffleScore != null && <MatchBadge score={track.smartShuffleScore} />}
                <span className="text-xs text-zinc-500 tabular-nums">{formatDuration(track.duration)}</span>
                <IconButton
                  label={`Remove ${track.title} from queue`}
                  onClick={() => removeFromQueue(index)}
                  className="w-7 h-7 opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                >
                  <X size={15} />
                </IconButton>
              </li>
            );
          })}
          {after > 0 && <li aria-hidden style={{ height: after }} />}
        </ol>
      </div>
    </>
  );
}

function Matches({ onQueued }: { onQueued: () => void }) {
  const recommendations = usePlayerStore((s) => s.recommendations);
  const { insertAsNextTrack, play } = usePlayerStore.getState();
  const addNotification = useUIStore((s) => s.addNotification);

  const handlePlayNext = async (rec: CompatibilityItem) => {
    await insertAsNextTrack(trackFromRecommendation(rec));
    addNotification({ type: 'success', message: `"${rec.title}" plays next.` });
    onQueued();
  };

  if (recommendations.length === 0) {
    return (
      <EmptyState icon={Sparkles} title="No matches yet">
        Play a song to see what mixes well with it. Songs need to be analyzed first.
      </EmptyState>
    );
  }

  return (
    <ul className="flex-1 overflow-y-auto px-3 pb-4">
      {recommendations.map((rec) => (
        <li key={rec.track_id} className="group flex items-center gap-3 px-2 py-2.5 rounded-xl hover:bg-white/[0.05]">
          <TrackArt track={trackFromRecommendation(rec)} />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium truncate">{rec.title}</p>
            <p className="mb-1 text-xs text-zinc-500 truncate">{rec.artist || 'Unknown Artist'}</p>
            <TrackBadges bpm={rec.bpm} musicalKey={rec.camelot_key} />
          </div>
          <MatchBadge score={rec.overall_score} />
          <IconButton label={`Play ${rec.title} next`} onClick={() => void handlePlayNext(rec)}>
            <ListEnd size={17} />
          </IconButton>
          <IconButton
            label={`Play ${rec.title} now`}
            onClick={() => void play(trackFromRecommendation(rec))}
            className="-ml-2"
          >
            <Play size={16} />
          </IconButton>
        </li>
      ))}
    </ul>
  );
}

export function QueueDrawer() {
  const queueOpen = useUIStore((s) => s.queueOpen);
  const setQueueOpen = useUIStore((s) => s.setQueueOpen);
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const upcomingCount = usePlayerStore((s) => Math.max(0, s.queue.length - s.queueIndex - 1));
  const [tab, setTab] = useState<Tab>('queue');
  const close = useCallback(() => setQueueOpen(false), [setQueueOpen]);

  if (!queueOpen) return null;

  return (
    <Drawer label="Queue" onClose={close} width="max-w-md">
      <header className="flex items-center justify-between px-5 pt-5 pb-4">
        <div>
          <h2 className="text-lg font-semibold">Queue</h2>
          <p className="text-xs text-zinc-500">{plural(upcomingCount, 'song')} up next</p>
        </div>
        <IconButton label="Close queue" onClick={close}>
          <X size={18} />
        </IconButton>
      </header>

      {currentTrack && (
        <div className="mx-5 mb-4 flex items-center gap-3 p-3 rounded-xl bg-indigo-500/10">
          <TrackArt track={currentTrack} playing={isPlaying} className="w-11 h-11" />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium truncate">{currentTrack.title}</p>
            <p className="text-xs text-zinc-400 truncate">{currentTrack.artist || 'Unknown Artist'}</p>
          </div>
          <TrackBadges bpm={currentTrack.bpm} musicalKey={currentTrack.musicalKey} />
        </div>
      )}

      <div className="px-5 pb-3">
        <SegmentedControl
          label="Queue view"
          options={[
            { value: 'queue', label: 'Up next' },
            { value: 'matches', label: 'Best matches' },
          ]}
          value={tab}
          onChange={setTab}
          className="w-full"
        />
      </div>

      {tab === 'queue' ? (
        <UpNext onShowMatches={() => setTab('matches')} />
      ) : (
        <Matches onQueued={() => setTab('queue')} />
      )}
    </Drawer>
  );
}

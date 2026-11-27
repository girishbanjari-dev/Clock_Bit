import { useState, useMemo, useEffect } from 'react';
import {
  ListMusic,
  Shuffle,
  Sparkles,
  RotateCw,
  X,
  Play,
  Trash2,
  Music,
  Disc3,
  Layers,
  ListPlus,
  Zap,
} from 'lucide-react';
import { usePlayerStore } from '../../stores/usePlayerStore';
import { useLibraryStore } from '../../stores/useLibraryStore';
import { useUIStore } from '../../stores/useUIStore';
import type { Track, CompatibilityItem } from '../../types';

function formatDuration(s?: number | null): string {
  if (!s || s <= 0) return '—';
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, '0')}`;
}

export function QueueDrawer() {
  const {
    currentTrack,
    queue,
    queueIndex,
    isPlaying,
    activeDeckId,
    deckA,
    deckB,
    isSmartShuffle,
    recommendations,
    toggleSmartShuffle,
    reshuffleFromCurrent,
    removeFromQueue,
    playQueueTrack,
    insertAsNextTrack,
    fetchRecommendations,
    play,
  } = usePlayerStore();

  const { queueOpen, setQueueOpen, addNotification } = useUIStore();
  const libraryTracks = useLibraryStore((s) => s.tracks);

  const [activeTab, setActiveTab] = useState<'queue' | 'matches'>('queue');

  // When opening or switching to matches tab, make sure recommendations are fresh
  useEffect(() => {
    if (queueOpen && currentTrack && recommendations.length === 0) {
      void fetchRecommendations();
    }
  }, [queueOpen, currentTrack, recommendations.length, fetchRecommendations]);

  const upcomingTracks = useMemo(() => {
    if (queue.length === 0) return [];
    const currentIdx = queueIndex >= 0 ? queueIndex : 0;
    return queue.slice(currentIdx + 1).map((track, i) => ({
      track,
      absoluteIndex: currentIdx + 1 + i,
      orderNumber: i + 1,
    }));
  }, [queue, queueIndex]);

  const incomingDeck = activeDeckId === 'A' ? deckB : deckA;

  const handleSetAsNext = async (rec: CompatibilityItem) => {
    const libTrack = libraryTracks.find((t) => t.id === rec.track_id);
    const trackToInsert: Track = libTrack
      ? {
          ...libTrack,
          smartShuffleScore: rec.overall_score,
          smartShuffleReason: rec.recommendation,
        }
      : {
          id: rec.track_id,
          title: rec.title,
          artist: rec.artist,
          format: 'mp3',
          bpm: rec.bpm,
          musicalKey: rec.camelot_key,
          energy: rec.energy,
          smartShuffleScore: rec.overall_score,
          smartShuffleReason: rec.recommendation,
        };

    await insertAsNextTrack(trackToInsert);
    setActiveTab('queue');
    addNotification({
      type: 'success',
      message: `"${rec.title}" is now cued for smooth AutoMix (${Math.round(rec.overall_score)}% Match).`,
    });
  };

  const handlePlayNow = async (rec: CompatibilityItem) => {
    const libTrack = libraryTracks.find((t) => t.id === rec.track_id);
    const trackToPlay: Track = libTrack || {
      id: rec.track_id,
      title: rec.title,
      artist: rec.artist,
      format: 'mp3',
      bpm: rec.bpm,
      musicalKey: rec.camelot_key,
      energy: rec.energy,
    };
    await play(trackToPlay);
    addNotification({
      type: 'info',
      message: `Now playing "${rec.title}".`,
    });
  };

  if (!queueOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-sm transition-opacity"
        onClick={() => setQueueOpen(false)}
      />

      {/* Drawer Panel */}
      <div className="relative w-full max-w-md bg-[#0f0f17] border-l border-white/10 h-full flex flex-col shadow-2xl z-10 animate-in slide-in-from-right duration-200">
        {/* Header */}
        <div className="p-4 border-b border-white/5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg gradient-accent flex items-center justify-center text-white shadow-md shadow-indigo-500/20">
              <ListMusic size={18} />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white flex items-center gap-2">
                AutoMix Queue
              </h2>
              <p className="text-[11px] text-zinc-400">
                Continuous harmonic and beat-matched playback
              </p>
            </div>
          </div>

          <button
            onClick={() => setQueueOpen(false)}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
            title="Close Queue"
          >
            <X size={18} />
          </button>
        </div>

        {/* Tab Switcher: Up Next vs Pick Next by Match */}
        <div className="flex border-b border-white/5 bg-white/[0.02]">
          <button
            onClick={() => setActiveTab('queue')}
            className={`flex-1 py-2.5 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer border-b-2 ${
              activeTab === 'queue'
                ? 'text-indigo-400 border-indigo-500 bg-white/[0.02]'
                : 'text-zinc-400 border-transparent hover:text-zinc-200'
            }`}
          >
            <ListMusic size={14} />
            <span>Up Next</span>
            <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-white/10 text-zinc-300">
              {upcomingTracks.length}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('matches')}
            className={`flex-1 py-2.5 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer border-b-2 ${
              activeTab === 'matches'
                ? 'text-cyan-400 border-cyan-500 bg-white/[0.02]'
                : 'text-zinc-400 border-transparent hover:text-zinc-200'
            }`}
          >
            <Sparkles size={14} className="text-cyan-400" />
            <span>Pick Next by Match</span>
            {recommendations.length > 0 && (
              <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-cyan-500/20 text-cyan-300 font-bold">
                {recommendations.length}
              </span>
            )}
          </button>
        </div>

        {/* Toolbar (in Queue tab) */}
        {activeTab === 'queue' && (
          <div className="px-4 py-2.5 bg-white/[0.02] border-b border-white/5 flex items-center justify-between gap-2">
            <button
              onClick={() => void toggleSmartShuffle()}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                isSmartShuffle
                  ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 shadow-sm shadow-indigo-500/20'
                  : 'bg-white/5 text-zinc-400 hover:text-white hover:bg-white/10 border border-white/5'
              }`}
              title="Toggle Smart Shuffle (Sequences tracks by Camelot key and BPM proximity)"
            >
              <Shuffle size={14} className={isSmartShuffle ? 'text-indigo-400' : ''} />
              <span>Smart Shuffle</span>
              {isSmartShuffle && <Sparkles size={12} className="text-indigo-300 animate-pulse" />}
            </button>

            {upcomingTracks.length > 1 && (
              <button
                onClick={() => void reshuffleFromCurrent()}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-zinc-400 hover:text-zinc-200 hover:bg-white/5 border border-transparent hover:border-white/5 transition-colors cursor-pointer"
                title="Re-order upcoming tracks to find best match from current song"
              >
                <RotateCw size={13} />
                <span>Reshuffle from Now</span>
              </button>
            )}
          </div>
        )}

        {/* Now Playing Card */}
        {currentTrack && (
          <div className="p-4 border-b border-white/5 bg-gradient-to-r from-indigo-950/30 to-purple-950/20">
            <p className="text-[10px] font-semibold tracking-wider uppercase text-indigo-400 mb-2 flex items-center gap-1.5">
              <Disc3 size={12} className={isPlaying ? 'animate-spin' : ''} />
              Now Playing (Deck {activeDeckId})
            </p>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg gradient-accent flex items-center justify-center text-white shrink-0 shadow-md shadow-indigo-500/20">
                <Music size={18} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold truncate text-white">{currentTrack.title}</p>
                <p className="text-xs text-zinc-400 truncate">{currentTrack.artist || 'Unknown Artist'}</p>
                <div className="flex items-center gap-2 mt-1">
                  {currentTrack.bpm && (
                    <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-indigo-500/20 text-indigo-300 font-medium">
                      {Math.round(currentTrack.bpm)} BPM
                    </span>
                  )}
                  {currentTrack.musicalKey && (
                    <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-purple-500/20 text-purple-300 font-medium">
                      {currentTrack.musicalKey}
                    </span>
                  )}
                  {currentTrack.duration && (
                    <span className="text-[10px] text-zinc-500">
                      {formatDuration(currentTrack.duration)}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Tab 1: Up Next Queue */}
        {activeTab === 'queue' && (
          <div className="flex-1 overflow-y-auto p-4 space-y-2">
            {upcomingTracks.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center py-12 text-zinc-500">
                <Layers size={36} className="text-zinc-600 mb-3" />
                <p className="text-sm font-medium text-zinc-400">No tracks up next</p>
                <p className="text-xs text-zinc-600 mt-1 max-w-[240px]">
                  Pick a matching song from the recommendations tab or toggle Smart Shuffle to fill the queue.
                </p>
                <div className="flex items-center gap-2 mt-4">
                  <button
                    onClick={() => setActiveTab('matches')}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 hover:bg-cyan-500/30 transition-colors cursor-pointer"
                  >
                    <Sparkles size={13} />
                    <span>Pick Next by Match</span>
                  </button>
                  <button
                    onClick={() => void toggleSmartShuffle()}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium gradient-accent text-white shadow-md shadow-indigo-500/20 cursor-pointer"
                  >
                    <Shuffle size={13} />
                    <span>Fill Queue</span>
                  </button>
                </div>
              </div>
            ) : (
              upcomingTracks.map(({ track, absoluteIndex, orderNumber }) => {
                const isStagedNext = incomingDeck.track?.id === track.id;
                const score = track.smartShuffleScore;
                const reason = track.smartShuffleReason;

                return (
                  <div
                    key={`${track.id}-${absoluteIndex}`}
                    className={`group relative flex items-center gap-3 p-2.5 rounded-xl border transition-all ${
                      isStagedNext
                        ? 'bg-cyan-950/20 border-cyan-500/30 shadow-sm shadow-cyan-500/10'
                        : 'bg-white/[0.02] border-white/5 hover:bg-white/[0.05] hover:border-white/10'
                    }`}
                  >
                    {/* Order Number & Play Jump Button */}
                    <div className="w-6 text-center shrink-0">
                      <span className="text-xs font-mono text-zinc-500 group-hover:hidden">
                        {orderNumber}
                      </span>
                      <button
                        onClick={() => void playQueueTrack(absoluteIndex)}
                        className="hidden group-hover:flex items-center justify-center w-6 h-6 rounded-full bg-indigo-500 text-white hover:scale-105 transition-transform cursor-pointer"
                        title="Play this track now"
                      >
                        <Play size={10} className="ml-0.5" />
                      </button>
                    </div>

                    {/* Track Details */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-xs font-medium text-zinc-200 truncate">{track.title}</p>
                        {isStagedNext && (
                          <span className="text-[9px] px-1.5 py-0.2 rounded-full bg-cyan-500/20 text-cyan-300 font-semibold shrink-0 animate-pulse">
                            Cued for AutoMix
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-zinc-500 truncate">{track.artist || 'Unknown Artist'}</p>

                      {/* Compatibility Match Badge & Metadata */}
                      <div className="flex items-center flex-wrap gap-1.5 mt-1">
                        {score != null && (
                          <span
                            className={`text-[9px] font-semibold px-1.5 py-0.5 rounded flex items-center gap-1 ${
                              score >= 90
                                ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/20'
                                : score >= 75
                                ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/20'
                                : 'bg-amber-500/15 text-amber-300 border border-amber-500/20'
                            }`}
                          >
                            <Sparkles size={9} />
                            {Math.round(score)}% Match
                          </span>
                        )}

                        {reason && (
                          <span className="text-[9px] text-zinc-400 font-mono truncate max-w-[160px]">
                            {reason}
                          </span>
                        )}

                        {!score && track.bpm && (
                          <span className="text-[9px] font-mono px-1 rounded bg-white/5 text-zinc-400">
                            {Math.round(track.bpm)} BPM
                          </span>
                        )}
                        {!score && track.musicalKey && (
                          <span className="text-[9px] font-mono px-1 rounded bg-white/5 text-zinc-400">
                            {track.musicalKey}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Duration & Delete Action */}
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[11px] text-zinc-500 font-mono">
                        {formatDuration(track.duration)}
                      </span>
                      <button
                        onClick={() => removeFromQueue(absoluteIndex)}
                        className="p-1 rounded text-zinc-600 hover:text-red-400 hover:bg-red-500/10 transition-colors opacity-0 group-hover:opacity-100 cursor-pointer"
                        title="Remove from queue"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* Tab 2: Pick Next Song by Matching It */}
        {activeTab === 'matches' && (
          <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
            <div className="px-1 py-1 flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-zinc-200 flex items-center gap-1.5">
                  <Sparkles size={13} className="text-cyan-400" />
                  Compatible Songs in Library
                </p>
                <p className="text-[11px] text-zinc-400">
                  Select a song below to queue it as the next AutoMix transition
                </p>
              </div>
              <button
                onClick={() => void fetchRecommendations()}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
                title="Recalculate matches"
              >
                <RotateCw size={13} />
              </button>
            </div>

            {recommendations.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center py-12 text-zinc-500">
                <Zap size={36} className="text-zinc-600 mb-3" />
                <p className="text-sm font-medium text-zinc-400">No matching tracks calculated yet</p>
                <p className="text-xs text-zinc-600 mt-1 max-w-[240px]">
                  Ensure audio analysis has completed on your library tracks.
                </p>
                <button
                  onClick={() => void fetchRecommendations()}
                  className="mt-4 flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium gradient-accent text-white shadow-md shadow-indigo-500/20 cursor-pointer"
                >
                  <RotateCw size={13} />
                  <span>Find Best Matches</span>
                </button>
              </div>
            ) : (
              recommendations.map((rec) => {
                const score = rec.overall_score;
                return (
                  <div
                    key={rec.track_id}
                    className="p-3 rounded-xl bg-white/[0.02] border border-white/5 hover:border-cyan-500/30 hover:bg-cyan-950/10 transition-all flex flex-col gap-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-white truncate">{rec.title}</p>
                        <p className="text-[11px] text-zinc-400 truncate">{rec.artist || 'Unknown Artist'}</p>
                      </div>

                      {/* Compatibility Badge */}
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 flex items-center gap-1 ${
                          score >= 90
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                            : score >= 75
                            ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                            : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                        }`}
                      >
                        <Sparkles size={10} />
                        {Math.round(score)}% Match
                      </span>
                    </div>

                    {/* Musical specs and reasoning */}
                    <div className="flex items-center gap-1.5 text-[10px]">
                      {rec.bpm && (
                        <span className="font-mono px-1.5 py-0.5 rounded bg-white/5 text-zinc-300">
                          {Math.round(rec.bpm)} BPM
                        </span>
                      )}
                      {rec.camelot_key && (
                        <span className="font-mono px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-300 font-semibold">
                          {rec.camelot_key}
                        </span>
                      )}
                      <span className="text-zinc-400 font-mono truncate max-w-[170px]">
                        {rec.recommendation}
                      </span>
                    </div>

                    {/* Action buttons: Set as Next or Play Now */}
                    <div className="flex items-center gap-2 pt-1 border-t border-white/5">
                      <button
                        onClick={() => void handleSetAsNext(rec)}
                        className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-semibold bg-cyan-500/15 text-cyan-300 hover:bg-cyan-500/25 border border-cyan-500/30 transition-colors cursor-pointer"
                        title="Insert as next song in queue and cue for Apple Music-style automix"
                      >
                        <ListPlus size={13} />
                        <span>Set as Next Song</span>
                      </button>

                      <button
                        onClick={() => void handlePlayNow(rec)}
                        className="px-3 py-1.5 rounded-lg text-xs font-medium text-zinc-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
                        title="Play this song right now"
                      >
                        Play Now
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>
    </div>
  );
}

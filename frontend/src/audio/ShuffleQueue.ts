/**
 * AutoMix AI — Shuffle Queue Engine.
 *
 * Implements Fisher–Yates random shuffle for Normal Shuffle mode,
 * playback history tracking, and duplicate prevention until queue exhaustion.
 */

import type { Track } from '../types';

/**
 * Fisher–Yates shuffle algorithm.
 * Randomly permutes an array in O(n) time with uniform distribution.
 */
export function fisherYatesShuffle<T>(array: T[]): T[] {
  const result = [...array];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export class ShuffleQueueManager {
  private history: Track[] = [];
  private maxHistorySize: number = 50;

  /**
   * Record a track into playback history.
   */
  public pushHistory(track: Track): void {
    if (!track) return;
    // Avoid immediate duplicate consecutive entry
    if (this.history.length > 0 && this.history[this.history.length - 1].id === track.id) {
      return;
    }
    this.history.push(track);
    if (this.history.length > this.maxHistorySize) {
      this.history.shift();
    }
  }

  /**
   * Get recent track IDs for exclusion.
   */
  public getRecentTrackIds(count: number = 5): number[] {
    return this.history.slice(-count).map((t) => t.id);
  }

  /**
   * Perform Normal Shuffle:
   * Keeps current track at current index, and shuffles all remaining unplayed tracks
   * with Fisher–Yates without repeating any track until the pool is exhausted.
   */
  public createNormalShuffleQueue(
    fullPool: Track[],
    currentTrack: Track | null,
    playedTracks: Track[] = []
  ): Track[] {
    if (!fullPool || fullPool.length === 0) return [];
    if (fullPool.length === 1) return [...fullPool];

    const currentId = currentTrack?.id;
    const playedIds = new Set(playedTracks.map((t) => t.id));

    // Candidates are tracks not yet played in the current cycle
    let candidates = fullPool.filter((t) => t.id !== currentId && !playedIds.has(t.id));

    // If remaining candidates are exhausted, reset candidate pool from full pool (excluding current)
    if (candidates.length === 0) {
      candidates = fullPool.filter((t) => t.id !== currentId);
    }

    const shuffled = fisherYatesShuffle(candidates);

    if (currentTrack) {
      return [...playedTracks, currentTrack, ...shuffled];
    }
    return shuffled;
  }

  public clearHistory(): void {
    this.history = [];
  }
}

export const shuffleQueueManager = new ShuffleQueueManager();

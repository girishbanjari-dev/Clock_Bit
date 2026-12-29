/**
 * AutoMix AI — High-Performance Synchronized Lyrics Engine
 *
 * Implements:
 * - requestAnimationFrame-based UI sync loop (no setInterval jitter)
 * - Sample-accurate binary search for active lyric line & word index
 * - Dynamic millisecond timing offset (+/- 250ms adjustment & persistence)
 * - Crossfade awareness (swaps to incoming deck when crossfade passes 50%)
 * - Instant seek recalculation & reactive subscription model
 */

import type { LyricLine, LyricWord } from '../types';
import { audioEngine } from './AudioEngine';

export interface LyricsSyncState {
  currentTime: number;
  activeLineIndex: number;
  activeWordIndex: number;
  activeLine: LyricLine | null;
  nextLine: LyricLine | null;
  offsetMs: number;
  lineProgress: number; // 0.0 to 1.0 progress through active line
}

type SyncListener = (state: LyricsSyncState) => void;

export class LyricsSyncEngine {
  private static instance: LyricsSyncEngine | null = null;

  private lines: LyricLine[] = [];
  private offsetMs = 0;
  private animFrameId: number | null = null;
  private isRunning = false;
  private listeners: Set<SyncListener> = new Set();

  private currentState: LyricsSyncState = {
    currentTime: 0,
    activeLineIndex: -1,
    activeWordIndex: -1,
    activeLine: null,
    nextLine: null,
    offsetMs: 0,
    lineProgress: 0,
  };

  private constructor() {
    // Load stored lyrics offset if present
    try {
      const stored = localStorage.getItem('automix_lyrics_offset_ms');
      if (stored) {
        this.offsetMs = parseInt(stored, 10) || 0;
        this.currentState.offsetMs = this.offsetMs;
      }
    } catch {}
  }

  public static getInstance(): LyricsSyncEngine {
    if (!LyricsSyncEngine.instance) {
      LyricsSyncEngine.instance = new LyricsSyncEngine();
    }
    return LyricsSyncEngine.instance;
  }

  /**
   * Set or update lyric lines for the currently active track.
   */
  public setLines(lines: LyricLine[]): void {
    this.lines = lines || [];
    this.recompute();
  }

  /**
   * Adjust timing offset by deltaMs (e.g. +250 or -250).
   */
  public adjustOffset(deltaMs: number): number {
    this.offsetMs = Math.max(-5000, Math.min(5000, this.offsetMs + deltaMs));
    this.persistOffset();
    this.recompute();
    return this.offsetMs;
  }

  /**
   * Reset timing offset back to 0ms.
   */
  public resetOffset(): void {
    this.offsetMs = 0;
    this.persistOffset();
    this.recompute();
  }

  public getOffset(): number {
    return this.offsetMs;
  }

  private persistOffset(): void {
    try {
      localStorage.setItem('automix_lyrics_offset_ms', this.offsetMs.toString());
    } catch {}
  }

  /**
   * Subscribe a component to sync state changes.
   */
  public subscribe(listener: SyncListener): () => void {
    this.listeners.add(listener);
    listener(this.currentState);

    if (this.listeners.size === 1) {
      this.startLoop();
    }

    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size === 0) {
        this.stopLoop();
      }
    };
  }

  /**
   * Binary search for the active line index:
   * Latest line whose timestamp <= targetTime.
   */
  private findActiveLineIndex(time: number): number {
    const arr = this.lines;
    if (!arr || arr.length === 0) return -1;
    if (time < arr[0].time) return -1;

    let low = 0;
    let high = arr.length - 1;
    let best = -1;

    while (low <= high) {
      const mid = (low + high) >> 1;
      if (arr[mid].time <= time) {
        best = mid;
        low = mid + 1; // Look for closer line later
      } else {
        high = mid - 1;
      }
    }
    return best;
  }

  /**
   * Binary search for active word within a line.
   */
  private findActiveWordIndex(words: LyricWord[], time: number): number {
    if (!words || words.length === 0) return -1;
    if (time < words[0].time) return -1;

    let low = 0;
    let high = words.length - 1;
    let best = -1;

    while (low <= high) {
      const mid = (low + high) >> 1;
      if (words[mid].time <= time) {
        best = mid;
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }
    return best;
  }

  /**
   * Get the current effective playback time from the audio engine,
   * accounting for dual-deck crossfade status and user offset.
   */
  public getEffectiveTime(): number {
    let rawTime = audioEngine.getCurrentTime();

    // Crossfade awareness:
    // If crossfade has progressed past midpoint towards incoming deck,
    // evaluate time on the incoming deck if it is already playing
    const crossPos = audioEngine.crossfader.position; // -1 to 1
    const activeId = audioEngine.activeDeckId;

    if (
      (activeId === 'A' && crossPos > 0.0) ||
      (activeId === 'B' && crossPos < 0.0)
    ) {
      const incomingDeck = audioEngine.incomingDeck;
      if (incomingDeck && incomingDeck.isPlaying) {
        rawTime = incomingDeck.currentTime;
      }
    }

    const effectiveTime = Math.max(0, rawTime + this.offsetMs / 1000);
    return effectiveTime;
  }

  /**
   * Instant recomputation of active line, word, and progress.
   */
  public recompute(): void {
    const effectiveTime = this.getEffectiveTime();
    const activeIdx = this.findActiveLineIndex(effectiveTime);

    const activeLine = activeIdx >= 0 && activeIdx < this.lines.length ? this.lines[activeIdx] : null;
    const nextLine =
      activeIdx + 1 >= 0 && activeIdx + 1 < this.lines.length ? this.lines[activeIdx + 1] : null;

    let activeWordIdx = -1;
    if (activeLine && activeLine.words && activeLine.words.length > 0) {
      activeWordIdx = this.findActiveWordIndex(activeLine.words, effectiveTime);
    }

    // Calculate line progress percentage
    let lineProgress = 0;
    if (activeLine) {
      const lineStart = activeLine.time;
      const lineEnd = nextLine ? nextLine.time : lineStart + 4.0;
      const span = lineEnd - lineStart;
      if (span > 0) {
        lineProgress = Math.max(0, Math.min(1, (effectiveTime - lineStart) / span));
      }
    }

    const hasChanged =
      this.currentState.activeLineIndex !== activeIdx ||
      this.currentState.activeWordIndex !== activeWordIdx ||
      this.currentState.activeLine !== activeLine ||
      this.currentState.nextLine !== nextLine ||
      this.currentState.offsetMs !== this.offsetMs;

    this.currentState = {
      currentTime: effectiveTime,
      activeLineIndex: activeIdx,
      activeWordIndex: activeWordIdx,
      activeLine,
      nextLine,
      offsetMs: this.offsetMs,
      lineProgress,
    };

    if (hasChanged) {
      this.notify();
    }
  }

  private notify(): void {
    for (const listener of this.listeners) {
      try {
        listener(this.currentState);
      } catch (err) {
        console.error('LyricsSyncEngine listener error:', err);
      }
    }
  }

  public startLoop(): void {
    if (this.isRunning) return;
    this.isRunning = true;

    const tick = () => {
      if (!this.isRunning) return;
      this.recompute();
      this.animFrameId = requestAnimationFrame(tick);
    };

    this.animFrameId = requestAnimationFrame(tick);
  }

  public stopLoop(): void {
    this.isRunning = false;
    if (this.animFrameId !== null) {
      cancelAnimationFrame(this.animFrameId);
      this.animFrameId = null;
    }
  }

  public getCurrentState(): LyricsSyncState {
    return this.currentState;
  }
}

export const lyricsSyncEngine = LyricsSyncEngine.getInstance();

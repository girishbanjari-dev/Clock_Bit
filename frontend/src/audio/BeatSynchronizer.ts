/**
 * AutoMix AI — Beat & Phrase Synchronizer
 *
 * Runs one automated DJ transition: cues the incoming deck, plays the EQ
 * automation, and drives the crossfader.
 */

import type { AudioDeck } from './AudioDeck';
import type { CrossfadeEngine } from './CrossfadeEngine';
import type { AudioScheduler } from './AudioScheduler';
import type { EQAutomationPoint } from '../types';

export interface TransitionRequest {
  /** Length of the crossover in seconds. */
  duration: number;
  /** Where the incoming track starts, in seconds. */
  incomingCue?: number;
  /** Playback rate that locks the incoming track to the outgoing tempo. */
  tempoAdjustment?: number;
  /** EQ moves, written as if Deck A were outgoing. */
  eqAutomation?: EQAutomationPoint[];
}

const MAX_TEMPO_STRETCH = 0.2;
const TEMPO_SETTLE_SECONDS = 4;

export class BeatSynchronizer {
  private deckA: AudioDeck;
  private deckB: AudioDeck;
  private crossfader: CrossfadeEngine;
  private scheduler: AudioScheduler;
  private abort: (() => void) | null = null;

  constructor(
    deckA: AudioDeck,
    deckB: AudioDeck,
    crossfader: CrossfadeEngine,
    scheduler: AudioScheduler
  ) {
    this.deckA = deckA;
    this.deckB = deckB;
    this.crossfader = crossfader;
    this.scheduler = scheduler;
  }

  /**
   * Mix from the active deck into the other one.
   *
   * @returns true once the incoming deck has taken over, false if cancelled.
   */
  public async executeTransition(
    request: TransitionRequest,
    activeDeck: 'A' | 'B',
    onProgress?: (pos: number) => void
  ): Promise<boolean> {
    if (this.abort) return false;

    const outgoing = activeDeck === 'A' ? this.deckA : this.deckB;
    const incoming = activeDeck === 'A' ? this.deckB : this.deckA;

    let cancelled = false;
    let settle: (completed: boolean) => void = () => {};
    this.abort = () => {
      cancelled = true;
      settle(false);
    };

    try {
      const rate = request.tempoAdjustment ?? 1.0;
      incoming.setPlaybackRate(Math.abs(rate - 1.0) < MAX_TEMPO_STRETCH ? rate : 1.0);
      incoming.seek(Math.max(0, request.incomingCue || 0));

      const applyEq = (point: EQAutomationPoint) => {
        // The backend always describes the outgoing track as deck_a
        outgoing.eq.apply(point.deck_a);
        incoming.eq.apply(point.deck_b);
      };
      const [initial, ...later] = request.eqAutomation ?? [];
      if (initial) applyEq(initial);

      const started = await incoming.play();
      if (cancelled || !started) return false;

      for (const point of later) {
        this.scheduler.scheduleIn(point.time_offset, () => applyEq(point));
      }

      const completed = await new Promise<boolean>((resolve) => {
        settle = resolve;
        this.crossfader.animateTo(
          activeDeck === 'A' ? 1.0 : -1.0,
          request.duration,
          onProgress,
          () => resolve(true)
        );
      });
      if (!completed) return false;

      outgoing.pause();
      void incoming.rampPlaybackRate(1.0, TEMPO_SETTLE_SECONDS);
      return true;
    } finally {
      this.abort = null;
      this.scheduler.clearAll();
      outgoing.eq.reset();
      incoming.eq.reset();
    }
  }

  public cancel(): void {
    this.abort?.();
  }

  public get synchronizing(): boolean {
    return this.abort !== null;
  }
}

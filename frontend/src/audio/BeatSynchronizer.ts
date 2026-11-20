/**
 * AutoMix AI — Beat & Phrase Synchronizer
 *
 * Coordinates sample-accurate beat alignment, tempo scaling, and automated
 * EQ contour execution during automated DJ transitions.
 */

import type { AudioDeck } from './AudioDeck';
import type { CrossfadeEngine } from './CrossfadeEngine';
import type { AudioScheduler } from './AudioScheduler';
import type { TransitionPlan } from '../types';

export class BeatSynchronizer {
  private deckA: AudioDeck;
  private deckB: AudioDeck;
  private crossfader: CrossfadeEngine;
  private scheduler: AudioScheduler;
  private isSynchronizing = false;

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
   * Execute an automated, sample-accurate transition using the AI transition plan.
   *
   * @param plan Transition plan computed by the backend intelligence engine
   * @param activeDeck Current active deck playing audio ('A' or 'B')
   * @param onComplete Callback invoked when the transition completes
   */
  public async executeTransition(
    plan: TransitionPlan,
    activeDeck: 'A' | 'B',
    onComplete?: () => void
  ): Promise<void> {
    if (this.isSynchronizing) return;
    this.isSynchronizing = true;

    const outgoingDeck = activeDeck === 'A' ? this.deckA : this.deckB;
    const incomingDeck = activeDeck === 'A' ? this.deckB : this.deckA;

    try {
      // 1. Sync Tempo: apply pitch adjustment to incoming deck
      if (plan.tempo_adjustment && Math.abs(plan.tempo_adjustment - 1.0) < 0.20) {
        incomingDeck.setPlaybackRate(plan.tempo_adjustment);
      }

      // 2. Cue incoming deck to scheduled drop point
      incomingDeck.seek(plan.incoming_start_cue);

      // 3. Setup initial EQ states from automation plan
      if (plan.eq_automation && plan.eq_automation.length > 0) {
        const initial = plan.eq_automation[0];
        const outEQ = activeDeck === 'A' ? initial.deck_a : initial.deck_b;
        const inEQ = activeDeck === 'A' ? initial.deck_b : initial.deck_a;

        outgoingDeck.eq.setLow(outEQ.low);
        outgoingDeck.eq.setMid(outEQ.mid);
        outgoingDeck.eq.setHigh(outEQ.high);

        incomingDeck.eq.setLow(inEQ.low);
        incomingDeck.eq.setMid(inEQ.mid);
        incomingDeck.eq.setHigh(inEQ.high);
      }

      // 4. Start incoming deck playback
      await incomingDeck.play();

      // 5. Schedule intermediate EQ points (e.g. Bass Swap at midpoint)
      if (plan.eq_automation && plan.eq_automation.length > 1) {
        for (let i = 1; i < plan.eq_automation.length; i++) {
          const pt = plan.eq_automation[i];
          const outEQ = activeDeck === 'A' ? pt.deck_a : pt.deck_b;
          const inEQ = activeDeck === 'A' ? pt.deck_b : pt.deck_a;

          this.scheduler.scheduleIn(pt.time_offset, () => {
            outgoingDeck.eq.setLow(outEQ.low);
            outgoingDeck.eq.setMid(outEQ.mid);
            outgoingDeck.eq.setHigh(outEQ.high);

            incomingDeck.eq.setLow(inEQ.low);
            incomingDeck.eq.setMid(inEQ.mid);
            incomingDeck.eq.setHigh(inEQ.high);
          });
        }
      }

      // 6. Execute crossfader transition across plan duration
      const targetPos = activeDeck === 'A' ? 1.0 : -1.0;
      await new Promise<void>((resolve) => {
        this.crossfader.animateTo(targetPos, plan.duration, undefined, () => {
          resolve();
        });
      });

      // 7. Transition Complete: Pause outgoing deck & reset EQs
      outgoingDeck.pause();
      outgoingDeck.eq.reset();
      incomingDeck.eq.reset();

      onComplete?.();
    } finally {
      this.isSynchronizing = false;
    }
  }

  public get synchronizing(): boolean {
    return this.isSynchronizing;
  }
}

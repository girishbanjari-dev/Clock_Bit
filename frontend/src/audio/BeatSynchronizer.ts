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
    enableTempoPitchSync: boolean | (() => void) = false,
    onComplete?: () => void
  ): Promise<void> {
    if (this.isSynchronizing) return;
    this.isSynchronizing = true;

    const cb = typeof enableTempoPitchSync === 'function' ? enableTempoPitchSync : onComplete;
    const pitchSync = typeof enableTempoPitchSync === 'boolean' ? enableTempoPitchSync : false;

    const outgoingDeck = activeDeck === 'A' ? this.deckA : this.deckB;
    const incomingDeck = activeDeck === 'A' ? this.deckB : this.deckA;

    try {
      // 1. Playback Rate & Pitch: Retain 100% normal original audio (1.00x)
      // Songs must never be pitch-shifted or tempo-warped during Apple Music automix.
      // Beat matching is achieved via sample-accurate downbeat drop cueing and Smart Shuffle.
      if (pitchSync && plan.tempo_adjustment && Math.abs(plan.tempo_adjustment - 1.0) < 0.20) {
        incomingDeck.setPlaybackRate(plan.tempo_adjustment);
      } else {
        incomingDeck.setPlaybackRate(1.0);
        outgoingDeck.setPlaybackRate(1.0);
      }

      // 2. Cue incoming deck to scheduled drop point
      const cuePoint = isFinite(plan.incoming_start_cue) ? Math.max(0, plan.incoming_start_cue) : 0;
      incomingDeck.seek(cuePoint);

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

      // 4. Start incoming deck playback safely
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
      const transitionDuration = isFinite(plan.duration) && plan.duration > 0 ? plan.duration : 8;
      await new Promise<void>((resolve) => {
        let finished = false;
        const done = () => {
          if (!finished) {
            finished = true;
            resolve();
          }
        };
        this.crossfader.animateTo(targetPos, transitionDuration, undefined, done);
        // Fallback safety timeout so transition never hangs
        setTimeout(done, (transitionDuration + 1.5) * 1000);
      });

      // 7. Transition Complete: Clear scheduled tasks, pause outgoing deck & reset EQs
      this.scheduler.clearAll();
      outgoingDeck.pause();
      outgoingDeck.seek(0);
      outgoingDeck.eq.reset();
      incomingDeck.eq.reset();

      // Guarantee incoming deck retains 1.0 original audio pitch and rate
      incomingDeck.setPlaybackRate(1.0);

      cb?.();
    } finally {
      this.isSynchronizing = false;
    }
  }

  public get synchronizing(): boolean {
    return this.isSynchronizing;
  }
}

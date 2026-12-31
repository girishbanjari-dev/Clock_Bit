/**
 * AutoMix AI — Mix Preview
 *
 * Plays just the transition between two songs on a pair of decks of its own, so
 * the listener's place in the real ones is never touched.
 */

import type { Track, TransitionPlan } from '../types';
import { AudioDeck } from './AudioDeck';
import { BeatSynchronizer } from './BeatSynchronizer';
import { CrossfadeEngine, type CrossfadeCurve } from './CrossfadeEngine';
import { fitBlend, LOCK_SECONDS } from './fitBlend';

export interface PreviewRequest {
  from: Track;
  to: Track;
  plan: TransitionPlan;
  /** Loudness trims in dB. */
  trims: { from: number; to: number };
  curve: CrossfadeCurve;
  loopPiece?: AudioBuffer | null;
}

const LEAD_IN_SECONDS = 6;
const LEAD_OUT_SECONDS = 6;
const POLL_MS = 20;

export class MixPreview {
  private readonly context: AudioContext;
  private readonly outgoing: AudioDeck;
  private readonly incoming: AudioDeck;
  private readonly crossfader: CrossfadeEngine;
  private readonly synchronizer: BeatSynchronizer;
  private run = 0;

  constructor(context: AudioContext, destination: AudioNode) {
    this.context = context;
    this.outgoing = new AudioDeck('A', context);
    this.incoming = new AudioDeck('B', context);
    const gains = [this.outgoing, this.incoming].map((deck) => {
      const gain = context.createGain();
      deck.outputNode.connect(gain);
      gain.connect(destination);
      deck.effects.echoOutput.connect(destination);
      return gain;
    });
    this.crossfader = new CrossfadeEngine(gains[0], gains[1], context);
    this.synchronizer = new BeatSynchronizer(this.outgoing, this.incoming, this.crossfader);
  }

  /** @returns true if the preview played to its end, false if it was stopped or failed. */
  public async play({ from, to, plan, trims, curve, loopPiece }: PreviewRequest): Promise<boolean> {
    this.stop();
    const run = ++this.run;
    const stopped = () => run !== this.run;

    this.crossfader.setCurve(curve);
    this.crossfader.setPosition(-1);
    await Promise.all([this.outgoing.loadTrack(from), this.incoming.loadTrack(to)]);
    this.outgoing.setTrim(trims.from);
    this.incoming.setTrim(trims.to);
    this.outgoing.seek(Math.max(0, plan.outgoing_start_cue - LEAD_IN_SECONDS));

    let finished = false;
    if ((await this.outgoing.play()) && !stopped()) {
      const start = plan.outgoing_start_cue - (plan.beat_matched || plan.echo ? LOCK_SECONDS : 0);
      await this.until(() => stopped() || !this.outgoing.isPlaying || this.outgoing.currentTime >= start);
      if (!stopped()) {
        const position = this.outgoing.currentTime;
        const blend = fitBlend(plan, plan.duration, position, this.outgoing.duration - position, undefined, loopPiece);
        const mixed = await this.synchronizer.executeTransition(blend, 'A');
        const end = this.context.currentTime + LEAD_OUT_SECONDS;
        await this.until(() => stopped() || !this.incoming.isPlaying || this.context.currentTime >= end);
        finished = mixed && !stopped();
      }
    }
    if (!stopped()) this.stop();
    return finished;
  }

  public stop(): void {
    this.run++;
    this.synchronizer.cancel();
    this.outgoing.unload();
    this.incoming.unload();
  }

  private until(condition: () => boolean): Promise<void> {
    return new Promise((resolve) => {
      const timer = window.setInterval(() => {
        if (!condition()) return;
        clearInterval(timer);
        resolve();
      }, POLL_MS);
    });
  }
}

/**
 * AutoMix AI — Beat & Phrase Synchronizer
 *
 * Runs one automated transition: cues the incoming deck, locks it to the beat
 * when the songs can be matched, plays the EQ automation, and drives the
 * crossfader.
 */

import type { AudioDeck } from './AudioDeck';
import { BeatLock, type BeatSync } from './BeatLock';
import type { CrossfadeEngine, FadeShape } from './CrossfadeEngine';
import type { EchoSettings } from './DeckEffects';
import type { EQAutomationPoint, FilterAutomationPoint } from '../types';

export interface TransitionRequest {
  /** Length of the crossover in seconds. */
  duration: number;
  /** Where the incoming track starts, in seconds. */
  incomingCue?: number;
  /** EQ moves, written as if Deck A were outgoing. */
  eqAutomation?: EQAutomationPoint[];
  /** Set to line the beats up, starting when the outgoing track reaches its cue. */
  sync?: BeatSync & { outgoingCue: number };
  /** High-pass sweeps in Hz, written as if Deck A were outgoing. */
  filterAutomation?: FilterAutomationPoint[];
  /** Bars that take the outgoing song's place from its cue on. */
  loop?: AudioBuffer;
  /** How the volumes move; see FadeShape. */
  shape?: FadeShape;
  /** Cut the outgoing track at its cue and let it echo; fed from `lead` seconds before. */
  echo?: EchoSettings & { lead: number };
}

const TEMPO_SETTLE_SECONDS = 3;
/** After a mix at the other song's tempo there is more to undo, so it takes longer. */
const TEMPO_RELEASE_SECONDS = 10;
/** A loop is scheduled this long ahead, to start exactly on the bar. */
const LOOP_AHEAD_SECONDS = 0.12;
const CUE_POLL_MS = 10;
/** Whatever the shape, the incoming song is under 3% of full volume up to here. */
const SILENT_UNTIL = 0.08;

export class BeatSynchronizer {
  private deckA: AudioDeck;
  private deckB: AudioDeck;
  private crossfader: CrossfadeEngine;
  private abort: (() => void) | null = null;
  private stopWaiting: (() => void) | null = null;

  constructor(deckA: AudioDeck, deckB: AudioDeck, crossfader: CrossfadeEngine) {
    this.deckA = deckA;
    this.deckB = deckB;
    this.crossfader = crossfader;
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
    const target = activeDeck === 'A' ? 1.0 : -1.0;
    const incomingCue = Math.max(0, request.incomingCue || 0);
    const { sync, echo, loop } = request;
    let looping = false;

    let cancelled = false;
    let completed = false;
    let lock: BeatLock | null = null;
    let settle: (completed: boolean) => void = () => {};
    this.abort = () => {
      cancelled = true;
      this.stopWaiting?.();
      settle(false);
    };

    try {
      incoming.setPlaybackRate(1.0);
      incoming.seek(incomingCue);
      const started = await incoming.play();
      if (cancelled || !started) return false;

      let duration = request.duration;
      if (sync) {
        lock = new BeatLock(outgoing, incoming, sync, sync.outgoingCue, incomingCue);
        const onCue = await this.waitForCue(outgoing, sync.outgoingCue, (left) => {
          if (echo && left <= echo.lead) outgoing.effects.openEcho(echo);
          if (loop && !looping && left <= LOOP_AHEAD_SECONDS) {
            looping = true;
            outgoing.startLoop(loop, outgoing.contextTimeAt(sync.outgoingCue));
          }
        });
        if (cancelled) return false;
        // Skipped while waiting for the bar to come round
        if (!onCue) duration = 0.5;
      }

      const scale = duration / request.duration;
      const automation = (request.eqAutomation ?? []).map((point) => ({
        ...point,
        time_offset: point.time_offset * scale,
      }));
      // The backend always describes the outgoing track as deck_a
      outgoing.eq.automate(automation.map((p) => ({ time: p.time_offset, bands: p.deck_a })));
      incoming.eq.automate(automation.map((p) => ({ time: p.time_offset, bands: p.deck_b })));
      const sweeps = request.filterAutomation ?? [];
      outgoing.effects.sweep(sweeps.map((p) => ({ time: p.time_offset * scale, hz: p.deck_a })));
      incoming.effects.sweep(sweeps.map((p) => ({ time: p.time_offset * scale, hz: p.deck_b })));
      if (echo) {
        outgoing.effects.closeEcho();
        if (lock) lock.silent = false;
      }

      completed = await new Promise<boolean>((resolve) => {
        settle = resolve;
        this.crossfader.animateTo(
          target,
          duration,
          (pos, progress) => {
            if (lock) {
              lock.progress = progress;
              lock.silent = !echo && progress < SILENT_UNTIL;
            }
            onProgress?.(pos);
          },
          () => resolve(true),
          request.shape
        );
      });
      if (!completed) return false;

      outgoing.pause();
      outgoing.stopLoop();
      return true;
    } finally {
      this.abort = null;
      lock?.stop();
      outgoing.setPlaybackRate(1.0);
      outgoing.stopLoop();
      // The glide has normally brought it home already, unless it was cut short
      if (completed) {
        void incoming.rampPlaybackRate(1.0, sync?.hold ? TEMPO_RELEASE_SECONDS : TEMPO_SETTLE_SECONDS);
      }
      outgoing.eq.reset();
      incoming.eq.reset();
      outgoing.effects.reset();
      incoming.effects.reset();
    }
  }

  /** @returns true at the cue, or false if told to stop waiting. */
  private waitForCue(deck: AudioDeck, cue: number, onWait: (left: number) => void): Promise<boolean> {
    return new Promise((resolve) => {
      const done = (reached: boolean) => {
        clearInterval(timer);
        this.stopWaiting = null;
        resolve(reached);
      };
      const timer = window.setInterval(() => {
        const left = cue - deck.currentTime;
        if (left <= 0) done(true);
        else onWait(left);
      }, CUE_POLL_MS);
      this.stopWaiting = () => done(false);
    });
  }

  /** Jump to the end of the running transition. */
  public finish(): void {
    if (this.stopWaiting) this.stopWaiting();
    else this.crossfader.finish();
  }

  public cancel(): void {
    this.abort?.();
  }

  public get synchronizing(): boolean {
    return this.abort !== null;
  }
}

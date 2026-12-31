/**
 * AutoMix AI — Beat Lock
 *
 * Keeps two playing decks on the same beat while the tempo glides from the
 * outgoing song's to the incoming one's. Audio elements start and seek with an
 * unpredictable delay, so the incoming deck is first placed by seeking, while it
 * is still silent, and then steered with speed changes too small to hear.
 */

import type { AudioDeck } from './AudioDeck';

export interface BeatSync {
  /** Tempo of the outgoing song. */
  outgoingBpm: number;
  /** Tempo of the incoming song, counted to sit closest to the outgoing one. */
  incomingBpm: number;
  /** Stay at the outgoing tempo instead of gliding to the incoming one. */
  hold?: boolean;
}

const TICK_MS = 40;
/** Larger errors are fixed by seeking, as long as nobody can hear it. */
const SEEK_ABOVE_SECONDS = 0.015;
const SEEK_SETTLE_MS = 300;
const MAX_SEEKS = 5;
/** Share of the error corrected per second, and the most it may bend the tempo. */
const STEER_GAIN = 0.8;
const MAX_STEER = 0.025;
const SMOOTHING = 0.25;

export class BeatLock {
  private readonly outgoing: AudioDeck;
  private readonly incoming: AudioDeck;
  private readonly sync: BeatSync;
  private readonly outgoingCue: number;
  private readonly incomingCue: number;
  private readonly timer: number;

  private tempo: number;
  private error = 0;
  private hasError = false;
  private seekLead = 0;
  private seeks = 0;
  private settledAt = 0;

  /** Progress of the blend from 0 to 1, or negative before it starts. */
  public progress = -1;
  /** Whether the incoming deck can still be moved without being heard. */
  public silent = true;

  constructor(
    outgoing: AudioDeck,
    incoming: AudioDeck,
    sync: BeatSync,
    outgoingCue: number,
    incomingCue: number
  ) {
    this.outgoing = outgoing;
    this.incoming = incoming;
    this.sync = sync;
    this.outgoingCue = outgoingCue;
    this.incomingCue = incomingCue;
    this.tempo = sync.outgoingBpm;
    this.settledAt = performance.now() + SEEK_SETTLE_MS;
    incoming.setPlaybackRate(this.tempo / sync.incomingBpm);
    this.timer = window.setInterval(() => this.tick(), TICK_MS);
  }

  /** Where the incoming song belongs, given where the outgoing one is. */
  public get target(): number {
    const beats = ((this.outgoing.currentTime - this.outgoingCue) * this.sync.outgoingBpm) / 60;
    return this.incomingCue + (beats * 60) / this.sync.incomingBpm;
  }

  /** How far the incoming song is ahead of the beat, in seconds. */
  public get offset(): number {
    return this.incoming.currentTime - this.target;
  }

  public stop(): void {
    clearInterval(this.timer);
  }

  private tick(): void {
    const { outgoingBpm, incomingBpm } = this.sync;
    const glide = this.sync.hold ? 0 : Math.min(1, Math.max(0, this.progress));
    this.tempo = outgoingBpm + (incomingBpm - outgoingBpm) * glide;

    // Once the outgoing file has run out there is nothing left to follow
    const following = this.outgoing.isPlaying && this.incoming.isPlaying;
    if (this.outgoing.isPlaying) this.setRate(this.outgoing, this.tempo / outgoingBpm);
    this.setRate(this.incoming, (this.tempo / incomingBpm) * (following ? 1 - this.steer() : 1));
  }

  private setRate(deck: AudioDeck, rate: number): void {
    if (Math.abs(deck.playbackRate - rate) > 0.0004) deck.setPlaybackRate(rate);
  }

  /** @returns the fraction by which to slow the incoming deck down. */
  private steer(): number {
    const now = performance.now();
    if (now < this.settledAt || this.incoming.audio.seeking || this.target < 0) return 0;

    const measured = this.offset;
    if (!this.hasError) {
      this.error = measured;
      this.hasError = true;
      return 0;
    }
    this.error += (measured - this.error) * SMOOTHING;

    if (this.silent && this.seeks < MAX_SEEKS && Math.abs(this.error) > SEEK_ABOVE_SECONDS) {
      // What is left over after a seek is how long seeking takes on this device
      if (this.seeks > 0) this.seekLead -= this.error;
      this.seeks++;
      this.incoming.seek(Math.max(0, this.target + this.seekLead));
      this.settledAt = now + SEEK_SETTLE_MS;
      this.hasError = false;
      return 0;
    }
    return Math.max(-MAX_STEER, Math.min(MAX_STEER, this.error * STEER_GAIN));
  }
}

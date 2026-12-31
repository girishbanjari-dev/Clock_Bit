/**
 * AutoMix AI — Deck Effects
 *
 * A high-pass filter for sweeps, and an echo that keeps ringing after the deck
 * itself has been faded out. Both are inaudible until a transition uses them.
 */

export interface EchoSettings {
  /** Seconds between repeats. */
  delay: number;
}

const FILTER_OPEN_HZ = 10;
const ECHO_FEEDBACK = 0.5;
const ECHO_LEVEL = 0.7;
const ECHO_LOW_CUT_HZ = 300;
const MAX_ECHO_DELAY = 2;
const EDGE_SECONDS = 0.015;

export class DeckEffects {
  public readonly input: BiquadFilterNode;
  /** Send the finished dry signal here to feed the echo. */
  public readonly echoInput: GainNode;
  /** Goes straight to the master, past the crossfader. */
  public readonly echoOutput: GainNode;
  private readonly context: AudioContext;
  private readonly delay: DelayNode;

  constructor(context: AudioContext) {
    this.context = context;

    this.input = context.createBiquadFilter();
    this.input.type = 'highpass';
    this.input.frequency.value = FILTER_OPEN_HZ;

    this.echoInput = context.createGain();
    this.echoInput.gain.value = 0;
    this.delay = context.createDelay(MAX_ECHO_DELAY);
    // Repeats lose their bass, so they don't muddy the next song's
    const lowCut = context.createBiquadFilter();
    lowCut.type = 'highpass';
    lowCut.frequency.value = ECHO_LOW_CUT_HZ;
    const feedback = context.createGain();
    feedback.gain.value = ECHO_FEEDBACK;
    this.echoOutput = context.createGain();
    this.echoOutput.gain.value = ECHO_LEVEL;

    this.echoInput.connect(this.delay);
    this.delay.connect(lowCut);
    lowCut.connect(feedback);
    feedback.connect(this.delay);
    lowCut.connect(this.echoOutput);
  }

  /** Sweep the filter through a series of frequencies, timed in seconds from now. */
  public sweep(points: { time: number; hz: number }[]): void {
    if (points.length === 0) return;
    const now = this.context.currentTime;
    const { frequency } = this.input;
    frequency.cancelScheduledValues(0);
    frequency.setValueAtTime(points[0].hz, now);
    for (const point of points) frequency.exponentialRampToValueAtTime(point.hz, now + point.time);
  }

  /** Start feeding the echo. */
  public openEcho({ delay }: EchoSettings): void {
    const now = this.context.currentTime;
    this.delay.delayTime.setValueAtTime(Math.min(MAX_ECHO_DELAY, delay), now);
    this.echoInput.gain.setTargetAtTime(1, now, EDGE_SECONDS);
  }

  /** Stop feeding the echo; what is already in it rings out. */
  public closeEcho(): void {
    this.echoInput.gain.setTargetAtTime(0, this.context.currentTime, EDGE_SECONDS);
  }

  public reset(): void {
    this.closeEcho();
    this.input.frequency.cancelScheduledValues(0);
    this.input.frequency.setTargetAtTime(FILTER_OPEN_HZ, this.context.currentTime, 0.02);
  }
}

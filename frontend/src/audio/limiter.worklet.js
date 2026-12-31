/**
 * AutoMix AI — Look-ahead peak limiter
 *
 * Delays the sound by a few milliseconds, so the gain can come down smoothly
 * before a peak arrives. Unlike a DynamicsCompressorNode, nothing gets past the
 * ceiling. Runs on the audio thread; plain JavaScript because worklets are loaded
 * as they are.
 */

const CEILING = 10 ** (-1 / 20);
const LOOKAHEAD_SECONDS = 0.005;
const RELEASE_SECONDS = 0.12;

export class PeakLimiter {
  constructor(sampleRate, channels = 2, ceiling = CEILING) {
    this.ceiling = ceiling;
    this.length = Math.max(1, Math.round(sampleRate * LOOKAHEAD_SECONDS));
    this.release = 1 - Math.exp(-1 / (sampleRate * RELEASE_SECONDS));
    this.delay = Array.from({ length: channels }, () => new Float32Array(this.length));
    this.position = 0;
    this.time = 0;
    // Lowest gain needed within the look-ahead, as a queue of rising gains
    this.minTimes = new Float64Array(this.length + 2);
    this.minGains = new Float64Array(this.length + 2);
    this.minHead = 0;
    this.minCount = 0;
    this.envelope = 1;
    // Averaging the envelope turns its steps into ramps
    this.recent = new Float64Array(this.length).fill(1);
    this.sum = this.length;
  }

  /** Limit one block in place of the output; channels missing from the input are silent. */
  process(input, output) {
    const frames = output[0].length;
    const { length, delay, minTimes, minGains, recent } = this;
    const slots = length + 2;

    for (let i = 0; i < frames; i++) {
      let peak = 0;
      for (let c = 0; c < delay.length; c++) {
        const sample = Math.abs(input[c]?.[i] ?? 0);
        if (sample > peak) peak = sample;
      }
      const needed = peak > this.ceiling ? this.ceiling / peak : 1;

      while (this.minCount > 0 && minGains[(this.minHead + this.minCount - 1) % slots] >= needed) this.minCount--;
      const tail = (this.minHead + this.minCount) % slots;
      minTimes[tail] = this.time;
      minGains[tail] = needed;
      this.minCount++;
      if (minTimes[this.minHead] < this.time - length) {
        this.minHead = (this.minHead + 1) % slots;
        this.minCount--;
      }
      const lowest = minGains[this.minHead];
      this.envelope = Math.min(lowest, this.envelope + (1 - this.envelope) * this.release);

      const p = this.position;
      this.sum += this.envelope - recent[p];
      recent[p] = this.envelope;
      const gain = Math.min(1, this.sum / length);

      for (let c = 0; c < delay.length; c++) {
        const line = delay[c];
        const delayed = line[p];
        line[p] = input[c]?.[i] ?? 0;
        if (output[c]) output[c][i] = delayed * gain;
      }
      this.position = p + 1 === length ? 0 : p + 1;
      this.time++;
    }
    // Rounding errors would otherwise build up over hours of playback
    if (this.position < frames) {
      let sum = 0;
      for (let i = 0; i < length; i++) sum += recent[i];
      this.sum = sum;
    }
  }
}

if (typeof registerProcessor === 'function') {
  registerProcessor(
    'peak-limiter',
    class extends AudioWorkletProcessor {
      constructor() {
        super();
        this.limiter = new PeakLimiter(sampleRate);
      }

      process([input], [output]) {
        this.limiter.process(input, output);
        return true;
      }
    }
  );
}

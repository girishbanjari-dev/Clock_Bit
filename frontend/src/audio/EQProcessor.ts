/**
 * AutoMix AI — 3-Band Equalizer Processor
 *
 * Implements Low-Shelf (250 Hz), Peaking Mid (1000 Hz, Q=1), and High-Shelf (4000 Hz)
 * filters for professional DJ frequency management and bass swapping.
 */

export class EQProcessor {
  private context: AudioContext;
  public lowFilter: BiquadFilterNode;
  public midFilter: BiquadFilterNode;
  public highFilter: BiquadFilterNode;

  // Cached values in dB
  private _lowGain = 0;
  private _midGain = 0;
  private _highGain = 0;

  constructor(context: AudioContext) {
    this.context = context;
    // 1. Low Shelf: 250 Hz (bass control & bass swaps)
    this.lowFilter = context.createBiquadFilter();
    this.lowFilter.type = 'lowshelf';
    this.lowFilter.frequency.value = 250;
    this.lowFilter.gain.value = 0;

    // 2. Mid Peaking: 1000 Hz, Q=1.0 (vocal presence & clarity)
    this.midFilter = context.createBiquadFilter();
    this.midFilter.type = 'peaking';
    this.midFilter.frequency.value = 1000;
    this.midFilter.Q.value = 1.0;
    this.midFilter.gain.value = 0;

    // 3. High Shelf: 4000 Hz (cymbals & high-frequency air)
    this.highFilter = context.createBiquadFilter();
    this.highFilter.type = 'highshelf';
    this.highFilter.frequency.value = 4000;
    this.highFilter.gain.value = 0;

    // Connect filter chain: low -> mid -> high
    this.lowFilter.connect(this.midFilter);
    this.midFilter.connect(this.highFilter);
  }

  public get inputNode(): AudioNode {
    return this.lowFilter;
  }

  public get outputNode(): AudioNode {
    return this.highFilter;
  }

  /** Ramp through a series of settings, timed in seconds from now. */
  public automate(points: { time: number; bands: { low: number; mid: number; high: number } }[]): void {
    if (points.length === 0) return;
    const now = this.context.currentTime;
    for (const [band, filter] of [
      ['low', this.lowFilter],
      ['mid', this.midFilter],
      ['high', this.highFilter],
    ] as const) {
      filter.gain.cancelScheduledValues(0);
      filter.gain.setValueAtTime(points[0].bands[band], now);
      for (const point of points) filter.gain.linearRampToValueAtTime(point.bands[band], now + point.time);
    }
  }

  private setGain(filter: BiquadFilterNode, gainDb: number): void {
    filter.gain.cancelScheduledValues(0);
    filter.gain.setTargetAtTime(gainDb, this.context.currentTime, 0.02);
  }

  public setLow(gainDb: number): void {
    const clamped = Math.max(-40, Math.min(12, gainDb));
    this._lowGain = clamped;
    this.setGain(this.lowFilter, clamped);
  }

  public setMid(gainDb: number): void {
    const clamped = Math.max(-40, Math.min(12, gainDb));
    this._midGain = clamped;
    this.setGain(this.midFilter, clamped);
  }

  public setHigh(gainDb: number): void {
    const clamped = Math.max(-40, Math.min(12, gainDb));
    this._highGain = clamped;
    this.setGain(this.highFilter, clamped);
  }

  public killBass(): void {
    this.setLow(-40);
  }

  public reset(): void {
    this.setLow(0);
    this.setMid(0);
    this.setHigh(0);
  }

  public getValues(): { low: number; mid: number; high: number } {
    return {
      low: this._lowGain,
      mid: this._midGain,
      high: this._highGain,
    };
  }
}

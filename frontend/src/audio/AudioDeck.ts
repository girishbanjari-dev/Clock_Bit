/**
 * AutoMix AI — AudioDeck Architecture
 *
 * Encapsulates an independent playback deck with 3-band EQ processing,
 * gain scaling, tempo / pitch synchronization, and time-tracking.
 */

import type { Track } from '../types';
import { EQProcessor } from './EQProcessor';

export class AudioDeck {
  public id: 'A' | 'B';
  public audio: HTMLAudioElement;
  public eq: EQProcessor;
  public deckGain: GainNode;
  private context: AudioContext;

  private _currentTrack: Track | null = null;
  private _isPlaying = false;
  private _playbackRate = 1.0;
  private _cuePosition = 0;
  private _rateRampTimer: number | null = null;
  private _pendingSeek: number | null = null;

  // Listeners
  public onTimeUpdate: ((time: number, duration: number) => void) | null = null;
  public onEnded: (() => void) | null = null;
  public onPlayStateChange: ((isPlaying: boolean) => void) | null = null;
  public onError: (() => void) | null = null;

  constructor(id: 'A' | 'B', context: AudioContext) {
    this.id = id;
    this.context = context;
    this.audio = new Audio();
    this.audio.crossOrigin = 'anonymous';
    this.audio.preload = 'auto';
    this.audio.preservesPitch = true;
    (this.audio as unknown as Record<string, boolean>).webkitPreservesPitch = true;
    (this.audio as unknown as Record<string, boolean>).mozPreservesPitch = true;

    // 1. Create Media Element Source
    const source = this.context.createMediaElementSource(this.audio);

    // 2. Create 3-Band EQ Processor
    this.eq = new EQProcessor(this.context);

    // 3. Create Deck Output Gain
    this.deckGain = this.context.createGain();
    this.deckGain.gain.value = 1.0;

    // Connect chain: Source -> EQ (low->mid->high) -> DeckGain
    source.connect(this.eq.inputNode);
    this.eq.outputNode.connect(this.deckGain);

    this.setupListeners();
  }

  public get outputNode(): AudioNode {
    return this.deckGain;
  }

  public get currentTrack(): Track | null {
    return this._currentTrack;
  }

  public get isPlaying(): boolean {
    return this._isPlaying;
  }

  public get currentTime(): number {
    return this.audio.currentTime || 0;
  }

  public get duration(): number {
    return this.audio.duration || 0;
  }

  public get playbackRate(): number {
    return this._playbackRate;
  }

  private setupListeners(): void {
    this.audio.addEventListener('timeupdate', () => {
      if (this.onTimeUpdate) {
        this.onTimeUpdate(this.audio.currentTime, this.audio.duration || 0);
      }
    });

    this.audio.addEventListener('durationchange', () => {
      if (this.onTimeUpdate && this.audio.duration) {
        this.onTimeUpdate(this.audio.currentTime, this.audio.duration);
      }
    });

    this.audio.addEventListener('play', () => {
      this._isPlaying = true;
      if (this.onPlayStateChange) this.onPlayStateChange(true);
    });

    this.audio.addEventListener('pause', () => {
      this._isPlaying = false;
      if (this.onPlayStateChange) this.onPlayStateChange(false);
    });

    // A seek requested before the file is readable is applied once it is
    this.audio.addEventListener('loadedmetadata', () => {
      if (this._pendingSeek !== null) {
        this.audio.currentTime = this._pendingSeek;
        this._pendingSeek = null;
      }
    });

    this.audio.addEventListener('error', () => {
      if (!this._currentTrack) return;
      this._isPlaying = false;
      if (this.onError) this.onError();
    });

    this.audio.addEventListener('ended', () => {
      this._isPlaying = false;
      if (this.onPlayStateChange) this.onPlayStateChange(false);
      if (this.onEnded) this.onEnded();
    });
  }

  public async loadTrack(track: Track): Promise<void> {
    this._currentTrack = track;
    this._pendingSeek = null;
    this._cuePosition = 0;
    this.audio.src = `/api/tracks/${track.id}/stream`;
    this.audio.load();
    this.setPlaybackRate(1.0);
  }

  /** Empty the deck and release the audio file. */
  public unload(): void {
    if (!this._currentTrack) return;
    this._currentTrack = null;
    this._pendingSeek = null;
    this.audio.pause();
    this.audio.removeAttribute('src');
    this.audio.load();
  }

  /** @returns whether playback actually started. */
  public async play(): Promise<boolean> {
    if (!this._currentTrack) return false;
    try {
      if (this.context.state === 'suspended') await this.context.resume();
      await this.audio.play();
      return true;
    } catch (err: unknown) {
      const error = err as Error;
      if (error.name !== 'AbortError') {
        console.warn(`Deck ${this.id} play warning:`, error);
      }
      return false;
    }
  }

  public pause(): void {
    this.audio.pause();
    // Loading another track straight away would drop the element's own event
    if (!this._isPlaying) return;
    this._isPlaying = false;
    this.onPlayStateChange?.(false);
  }

  public seek(timeSeconds: number): void {
    if (!isFinite(timeSeconds) || timeSeconds < 0) return;
    if (this.audio.readyState >= 1) {
      this.audio.currentTime = timeSeconds;
    } else {
      this._pendingSeek = timeSeconds;
    }
  }

  public cue(): void {
    this.pause();
    this.seek(this._cuePosition);
  }

  public setCuePoint(timeSeconds: number): void {
    this._cuePosition = timeSeconds;
  }

  public setPlaybackRate(rate: number): void {
    this.stopRateRamp();
    this.applyRate(rate);
  }

  private stopRateRamp(): void {
    if (this._rateRampTimer !== null) {
      clearInterval(this._rateRampTimer);
      this._rateRampTimer = null;
    }
  }

  private applyRate(rate: number): void {
    // Safe pitch-preserving range (±30%)
    const clamped = Math.max(0.7, Math.min(1.3, rate));
    this._playbackRate = clamped;
    this.audio.preservesPitch = true;
    (this.audio as unknown as Record<string, boolean>).webkitPreservesPitch = true;
    (this.audio as unknown as Record<string, boolean>).mozPreservesPitch = true;
    this.audio.playbackRate = clamped;
  }

  /**
   * Smoothly interpolate playback rate back to target rate (e.g., 1.0 original speed/pitch)
   * over a specified duration using ease-in-out cosine curve.
   */
  public rampPlaybackRate(targetRate: number, durationSeconds = 1.5): Promise<void> {
    this.stopRateRamp();
    const startRate = this._playbackRate;
    if (Math.abs(startRate - targetRate) < 0.002) {
      this.applyRate(targetRate);
      return Promise.resolve();
    }

    return new Promise((resolve) => {
      const startTime = performance.now();
      // A timer rather than requestAnimationFrame, which stops in background tabs
      this._rateRampTimer = window.setInterval(() => {
        const progress = Math.min(1.0, (performance.now() - startTime) / (durationSeconds * 1000));
        // Cosine ease-in-out for natural, imperceptible tempo settling
        const ease = 0.5 * (1 - Math.cos(Math.PI * progress));
        this.applyRate(startRate + (targetRate - startRate) * ease);
        if (progress >= 1.0) {
          this.stopRateRamp();
          resolve();
        }
      }, 50);
    });
  }

  /**
   * Automatically synchronize this deck's tempo to match a target BPM.
   */
  public syncBpmTo(targetBpm: number): void {
    if (!this._currentTrack || !this._currentTrack.bpm || targetBpm <= 0) return;
    const ratio = targetBpm / this._currentTrack.bpm;
    this.setPlaybackRate(ratio);
  }

  public setVolume(volume: number): void {
    const clamped = Math.max(0, Math.min(1, volume));
    this.audio.volume = clamped;
  }
}

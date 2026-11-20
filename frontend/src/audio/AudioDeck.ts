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

  // Listeners
  public onTimeUpdate: ((time: number, duration: number) => void) | null = null;
  public onEnded: (() => void) | null = null;
  public onPlayStateChange: ((isPlaying: boolean) => void) | null = null;

  constructor(id: 'A' | 'B', context: AudioContext) {
    this.id = id;
    this.context = context;
    this.audio = new Audio();
    this.audio.preload = 'metadata';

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

    this.audio.addEventListener('ended', () => {
      this._isPlaying = false;
      if (this.onPlayStateChange) this.onPlayStateChange(false);
      if (this.onEnded) this.onEnded();
    });
  }

  public async loadTrack(track: Track): Promise<void> {
    this._currentTrack = track;
    this.audio.src = `/api/tracks/${track.id}/stream`;
    this.audio.load();
    this._cuePosition = 0;
    this.setPlaybackRate(1.0);
  }

  public async play(): Promise<void> {
    if (this.context.state === 'suspended') {
      await this.context.resume();
    }
    if (this.audio.src) {
      await this.audio.play();
    }
  }

  public pause(): void {
    this.audio.pause();
  }

  public seek(timeSeconds: number): void {
    if (isFinite(timeSeconds) && timeSeconds >= 0) {
      this.audio.currentTime = timeSeconds;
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
    // Standard pitch control range: 0.85 to 1.15 (±15%)
    const clamped = Math.max(0.7, Math.min(1.3, rate));
    this._playbackRate = clamped;
    this.audio.playbackRate = clamped;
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

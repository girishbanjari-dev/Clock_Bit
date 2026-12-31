/**
 * AutoMix AI — Dual-Deck Audio Engine
 *
 * Coordinates Deck A and Deck B with 3-band EQs, Equal-Power Crossfader,
 * beat synchronizer, and master output routing.
 */

import type { Track } from '../types';
import { AudioDeck } from './AudioDeck';
import { CrossfadeEngine } from './CrossfadeEngine';
import limiterUrl from './limiter.worklet.js?url&no-inline';
import { MixPreview } from './MixPreview';
import { BeatSynchronizer, type TransitionRequest } from './BeatSynchronizer';

export class AudioEngine {
  private static instance: AudioEngine | null = null;

  public audioContext: AudioContext;
  public masterGain: GainNode;
  public masterLimiter: AudioNode;
  public analyser: AnalyserNode;

  public deckA: AudioDeck;
  public deckB: AudioDeck;
  public crossfader: CrossfadeEngine;
  public synchronizer: BeatSynchronizer;

  private crossfadeGainA: GainNode;
  private crossfadeGainB: GainNode;

  private _preview: MixPreview | null = null;

  public activeDeckId: 'A' | 'B' = 'A';
  private _masterVolume = 0.75;

  // Global callbacks
  private onTimeUpdateCallback: ((time: number, duration: number, deckId: 'A' | 'B') => void) | null = null;
  private onPlayStateChangeCallback: ((isPlaying: boolean, deckId: 'A' | 'B') => void) | null = null;
  private onEndedCallback: ((deckId: 'A' | 'B') => void) | null = null;
  private onErrorCallback: ((deckId: 'A' | 'B') => void) | null = null;
  private onCrossfadeChangeCallback: ((pos: number) => void) | null = null;

  private constructor() {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.audioContext = new AudioContextClass();

    // Master nodes
    this.masterGain = this.audioContext.createGain();
    this.masterGain.gain.value = this._masterVolume;

    // Stands in until the real limiter has loaded, or where worklets are unavailable
    this.masterLimiter = new DynamicsCompressorNode(this.audioContext, {
      threshold: -3,
      knee: 0,
      ratio: 20,
      attack: 0.001,
      release: 0.1,
    });

    this.analyser = this.audioContext.createAnalyser();
    this.analyser.fftSize = 256;

    this.masterGain.connect(this.masterLimiter);
    this.masterLimiter.connect(this.analyser);
    this.analyser.connect(this.audioContext.destination);

    // Crossfade gain nodes
    this.crossfadeGainA = this.audioContext.createGain();
    this.crossfadeGainB = this.audioContext.createGain();

    this.crossfadeGainA.connect(this.masterGain);
    this.crossfadeGainB.connect(this.masterGain);

    // Initialize Decks
    this.deckA = new AudioDeck('A', this.audioContext);
    this.deckB = new AudioDeck('B', this.audioContext);

    this.deckA.outputNode.connect(this.crossfadeGainA);
    this.deckB.outputNode.connect(this.crossfadeGainB);
    // Echoes ring on after their deck has been faded out
    this.deckA.effects.echoOutput.connect(this.masterGain);
    this.deckB.effects.echoOutput.connect(this.masterGain);

    // Initialize Crossfader and Beat Synchronizer
    this.crossfader = new CrossfadeEngine(this.crossfadeGainA, this.crossfadeGainB, this.audioContext);
    this.synchronizer = new BeatSynchronizer(this.deckA, this.deckB, this.crossfader);

    this.setupDeckSync();
    void this.installLimiter();
  }

  public static getInstance(): AudioEngine {
    if (!AudioEngine.instance) {
      AudioEngine.instance = new AudioEngine();
    }
    return AudioEngine.instance;
  }

  private async installLimiter(): Promise<void> {
    try {
      await this.audioContext.audioWorklet.addModule(limiterUrl);
      const limiter = new AudioWorkletNode(this.audioContext, 'peak-limiter', { outputChannelCount: [2] });
      limiter.connect(this.analyser);
      this.masterGain.connect(limiter);
      this.masterGain.disconnect(this.masterLimiter);
      this.masterLimiter.disconnect();
      this.masterLimiter = limiter;
    } catch (err) {
      console.warn('Peak limiter unavailable, using a compressor instead:', err);
    }
  }

  private setupDeckSync(): void {
    for (const deck of [this.deckA, this.deckB]) {
      deck.onTimeUpdate = (time, duration) => this.onTimeUpdateCallback?.(time, duration, deck.id);
      deck.onPlayStateChange = (isPlaying) => this.onPlayStateChangeCallback?.(isPlaying, deck.id);
      deck.onEnded = () => this.onEndedCallback?.(deck.id);
      deck.onError = () => this.onErrorCallback?.(deck.id);
    }
  }

  /** Plays transitions on the side; created the first time it is needed. */
  public get preview(): MixPreview {
    this._preview ??= new MixPreview(this.audioContext, this.masterGain);
    return this._preview;
  }

  /**
   * Load the bars that a transition holds a song on.
   * @param follows Where the song is when they take over, to match its level.
   */
  public async loadClip(trackId: number, start: number, length: number, follows: number): Promise<AudioBuffer> {
    const answer = await fetch(`/api/tracks/${trackId}/clip?start=${start}&length=${length}&follows=${follows}`);
    if (!answer.ok) throw new Error(`The server answered with ${answer.status}`);
    return this.audioContext.decodeAudioData(await answer.arrayBuffer());
  }

  public getDeck(id: 'A' | 'B'): AudioDeck {
    return id === 'A' ? this.deckA : this.deckB;
  }

  public get isTransitioning(): boolean {
    return this.synchronizer.synchronizing;
  }

  public get activeDeck(): AudioDeck {
    return this.activeDeckId === 'A' ? this.deckA : this.deckB;
  }

  public get incomingDeck(): AudioDeck {
    return this.activeDeckId === 'A' ? this.deckB : this.deckA;
  }

  public async resumeContext(): Promise<void> {
    if (this.audioContext.state === 'suspended') {
      await this.audioContext.resume();
    }
  }

  /**
   * Load and play track on active deck. Routes crossfader 100% to active deck.
   */
  public async loadAndPlay(track: Track): Promise<boolean> {
    this.cancelTransition();
    this.incomingDeck.pause();
    this.crossfadeTo(this.activeDeckId);

    await this.activeDeck.loadTrack(track);
    return this.activeDeck.play();
  }

  public async play(): Promise<boolean> {
    await this.resumeContext();
    // Paused halfway through a mix: both songs carry on
    if (this.isTransitioning) void this.incomingDeck.play();
    return this.activeDeck.play();
  }

  public pause(): void {
    this.deckA.pause();
    this.deckB.pause();
    // Transitions run on the audio clock, so stopping it holds the mix in place
    if (this.isTransitioning) void this.audioContext.suspend();
  }

  public seek(timeSeconds: number): void {
    this.activeDeck.seek(timeSeconds);
  }

  public setVolume(volume: number): void {
    const clamped = Math.max(0, Math.min(1, volume));
    this._masterVolume = clamped;
    this.masterGain.gain.setTargetAtTime(clamped, this.audioContext.currentTime, 0.015);
  }

  public getCurrentTime(): number {
    return this.activeDeck.currentTime;
  }

  public getDuration(): number {
    return this.activeDeck.duration;
  }

  /**
   * Preload an upcoming track on the idle/incoming deck ready for mixing.
   */
  public async preloadUpcomingTrack(track: Track): Promise<void> {
    await this.incomingDeck.loadTrack(track);
  }

  /**
   * Mix into the incoming deck, which becomes the active deck when done.
   *
   * @returns true if the mix completed, false if it was cancelled or could not start.
   */
  public async transition(request: TransitionRequest): Promise<boolean> {
    if (this.isTransitioning) return false;
    const incomingId = this.incomingDeck.id;
    const completed = await this.synchronizer.executeTransition(request, this.activeDeckId, (pos) =>
      this.onCrossfadeChangeCallback?.(pos)
    );
    if (completed) this.activeDeckId = incomingId;
    return completed;
  }

  /** Skip to the end of a running mix. */
  public finishTransition(): void {
    this.synchronizer.finish();
    void this.resumeContext();
  }

  /** Abandon a running mix and return to the active deck. */
  public cancelTransition(): void {
    if (!this.isTransitioning) return;
    this.synchronizer.cancel();
    this.incomingDeck.pause();
    this.crossfadeTo(this.activeDeckId);
  }

  /** Make the other deck active after a mix performed by hand. */
  public handOver(): void {
    this.activeDeck.pause();
    this.activeDeckId = this.incomingDeck.id;
  }

  private crossfadeTo(deckId: 'A' | 'B'): void {
    this.crossfader.setPosition(deckId === 'A' ? -1.0 : 1.0);
    this.onCrossfadeChangeCallback?.(this.crossfader.position);
  }

  public setCrossfadePosition(pos: number): void {
    if (this.isTransitioning) return;
    this.crossfader.setPosition(pos);
    this.onCrossfadeChangeCallback?.(this.crossfader.position);
  }

  // Listener Setters
  public setOnTimeUpdate(cb: (time: number, duration: number, deckId: 'A' | 'B') => void): void {
    this.onTimeUpdateCallback = cb;
  }

  public setOnPlayStateChange(cb: (isPlaying: boolean, deckId: 'A' | 'B') => void): void {
    this.onPlayStateChangeCallback = cb;
  }

  public setOnEnded(cb: (deckId: 'A' | 'B') => void): void {
    this.onEndedCallback = cb;
  }

  public setOnError(cb: (deckId: 'A' | 'B') => void): void {
    this.onErrorCallback = cb;
  }

  public setOnCrossfadeChange(cb: (pos: number) => void): void {
    this.onCrossfadeChangeCallback = cb;
  }
}

export const audioEngine = AudioEngine.getInstance();

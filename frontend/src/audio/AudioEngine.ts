/**
 * AutoMix AI — Dual-Deck Audio Engine
 *
 * Coordinates Deck A and Deck B with 3-band EQs, Equal-Power Crossfader,
 * sample-accurate scheduler, and master output routing.
 */

import type { Track, TransitionPlan } from '../types';
import { AudioDeck } from './AudioDeck';
import { CrossfadeEngine } from './CrossfadeEngine';
import { AudioScheduler } from './AudioScheduler';
import { BeatSynchronizer } from './BeatSynchronizer';

export class AudioEngine {
  private static instance: AudioEngine | null = null;

  public audioContext: AudioContext;
  public masterGain: GainNode;
  public masterLimiter: DynamicsCompressorNode;
  public analyser: AnalyserNode;

  public deckA: AudioDeck;
  public deckB: AudioDeck;
  public crossfader: CrossfadeEngine;
  public scheduler: AudioScheduler;
  public synchronizer: BeatSynchronizer;

  private crossfadeGainA: GainNode;
  private crossfadeGainB: GainNode;

  public activeDeckId: 'A' | 'B' = 'A';
  private _masterVolume = 0.75;
  private isTransitioning = false;

  // Global callbacks
  private onTimeUpdateCallback: ((time: number, duration: number, deckId: 'A' | 'B') => void) | null = null;
  private onPlayStateChangeCallback: ((isPlaying: boolean, deckId: 'A' | 'B') => void) | null = null;
  private onEndedCallback: ((deckId: 'A' | 'B') => void) | null = null;
  private onCrossfadeChangeCallback: ((pos: number) => void) | null = null;

  private constructor() {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.audioContext = new AudioContextClass();

    // Master nodes
    this.masterGain = this.audioContext.createGain();
    this.masterGain.gain.value = this._masterVolume;

    // Master Peak Limiter: transparent anti-clipping protection
    this.masterLimiter = this.audioContext.createDynamicsCompressor();
    this.masterLimiter.threshold.setValueAtTime(-0.5, this.audioContext.currentTime);
    this.masterLimiter.knee.setValueAtTime(0, this.audioContext.currentTime);
    this.masterLimiter.ratio.setValueAtTime(20, this.audioContext.currentTime);
    this.masterLimiter.attack.setValueAtTime(0.003, this.audioContext.currentTime);
    this.masterLimiter.release.setValueAtTime(0.05, this.audioContext.currentTime);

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

    // Initialize Crossfader, Scheduler, and Beat Synchronizer
    this.crossfader = new CrossfadeEngine(this.crossfadeGainA, this.crossfadeGainB, this.audioContext);
    this.scheduler = new AudioScheduler(this.audioContext);
    this.synchronizer = new BeatSynchronizer(
      this.deckA,
      this.deckB,
      this.crossfader,
      this.scheduler
    );

    this.setupDeckSync();
  }

  public static getInstance(): AudioEngine {
    if (!AudioEngine.instance) {
      AudioEngine.instance = new AudioEngine();
    }
    return AudioEngine.instance;
  }

  private setupDeckSync(): void {
    // Deck A listeners
    this.deckA.onTimeUpdate = (time, duration) => {
      if (this.onTimeUpdateCallback) {
        this.onTimeUpdateCallback(time, duration, 'A');
      }
    };
    this.deckA.onPlayStateChange = (isPlaying) => {
      if (this.onPlayStateChangeCallback) {
        this.onPlayStateChangeCallback(isPlaying, 'A');
      }
    };
    this.deckA.onEnded = () => {
      if (this.onEndedCallback) {
        this.onEndedCallback('A');
      }
    };

    // Deck B listeners
    this.deckB.onTimeUpdate = (time, duration) => {
      if (this.onTimeUpdateCallback) {
        this.onTimeUpdateCallback(time, duration, 'B');
      }
    };
    this.deckB.onPlayStateChange = (isPlaying) => {
      if (this.onPlayStateChangeCallback) {
        this.onPlayStateChangeCallback(isPlaying, 'B');
      }
    };
    this.deckB.onEnded = () => {
      if (this.onEndedCallback) {
        this.onEndedCallback('B');
      }
    };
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
  public async loadAndPlay(track: Track): Promise<void> {
    await this.resumeContext();
    const deck = this.activeDeck;

    // Reset crossfader to active deck
    const targetPos = this.activeDeckId === 'A' ? -1.0 : 1.0;
    this.crossfader.setPosition(targetPos);
    if (this.onCrossfadeChangeCallback) {
      this.onCrossfadeChangeCallback(targetPos);
    }

    await deck.loadTrack(track);
    await deck.play();
  }

  public async play(): Promise<void> {
    await this.resumeContext();
    await this.activeDeck.play();
  }

  public pause(): void {
    this.deckA.pause();
    this.deckB.pause();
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
   * Smoothly crossfade from active deck to incoming deck over durationSeconds.
   */
  public async transitionToIncoming(
    durationSeconds = 8,
    onComplete?: () => void
  ): Promise<void> {
    if (this.isTransitioning) return;
    this.isTransitioning = true;

    await this.resumeContext();
    const current = this.activeDeck;
    const incoming = this.incomingDeck;
    const targetPos = this.activeDeckId === 'A' ? 1.0 : -1.0;

    // Start incoming deck playing
    await incoming.play();

    // Animate equal-power crossfader
    this.crossfader.animateTo(
      targetPos,
      durationSeconds,
      (pos) => {
        if (this.onCrossfadeChangeCallback) {
          this.onCrossfadeChangeCallback(pos);
        }
      },
      () => {
        // Transition completed: pause previous deck and swap active designation
        current.pause();
        current.seek(0);
        this.activeDeckId = this.activeDeckId === 'A' ? 'B' : 'A';
        this.deckA.setPlaybackRate(1.0);
        this.deckB.setPlaybackRate(1.0);
        this.isTransitioning = false;
        if (onComplete) onComplete();
      }
    );
  }

  /**
   * Execute an automated transition guided by an intelligent TransitionPlan.
   *
   * @param plan Transition plan with cues and EQ automation
   * @param enableTempoPitchSync Optional turntable tempo pitch stretching (false by default for Apple Music parity)
   * @param onComplete Callback invoked when the transition completes
   */
  public async executeSmartTransition(
    plan: TransitionPlan,
    enableTempoPitchSync: boolean | (() => void) = false,
    onComplete?: () => void
  ): Promise<void> {
    if (this.isTransitioning) return;
    this.isTransitioning = true;

    const cb = typeof enableTempoPitchSync === 'function' ? enableTempoPitchSync : onComplete;
    const pitchSync = typeof enableTempoPitchSync === 'boolean' ? enableTempoPitchSync : false;

    await this.resumeContext();

    try {
      await this.synchronizer.executeTransition(plan, this.activeDeckId, pitchSync, () => {
        this.activeDeckId = this.activeDeckId === 'A' ? 'B' : 'A';
        this.isTransitioning = false;
        if (cb) cb();
      });
    } catch (err) {
      this.isTransitioning = false;
      throw err;
    }
  }

  public setCrossfadePosition(pos: number): void {
    this.crossfader.setPosition(pos);
    if (this.onCrossfadeChangeCallback) {
      this.onCrossfadeChangeCallback(pos);
    }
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

  public setOnCrossfadeChange(cb: (pos: number) => void): void {
    this.onCrossfadeChangeCallback = cb;
  }
}

export const audioEngine = AudioEngine.getInstance();

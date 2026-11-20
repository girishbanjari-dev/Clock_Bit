/**
 * AutoMix AI — Core Audio Engine
 *
 * Manages audio streaming, hardware audio output, volume scaling,
 * seeking, and playback state synchronization with the Web Audio API.
 */

import type { Track } from '../types';

export class AudioEngine {
  private static instance: AudioEngine | null = null;

  private audio: HTMLAudioElement;
  private audioContext: AudioContext | null = null;
  private gainNode: GainNode | null = null;
  private isInitialized = false;

  // Listeners
  private onTimeUpdateCallback: ((time: number, duration: number) => void) | null = null;
  private onEndedCallback: (() => void) | null = null;
  private onPlayStateChangeCallback: ((isPlaying: boolean) => void) | null = null;
  private onErrorCallback: ((error: string) => void) | null = null;

  private constructor() {
    this.audio = new Audio();
    this.audio.preload = 'metadata';
    this.setupListeners();
  }

  public static getInstance(): AudioEngine {
    if (!AudioEngine.instance) {
      AudioEngine.instance = new AudioEngine();
    }
    return AudioEngine.instance;
  }

  /**
   * Lazy-initialize AudioContext upon user gesture (browser autoplay policy requirement).
   */
  public initContext(): void {
    if (this.isInitialized) return;

    try {
      const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioContextClass) {
        this.audioContext = new AudioContextClass();
        const source = this.audioContext.createMediaElementSource(this.audio);
        this.gainNode = this.audioContext.createGain();
        source.connect(this.gainNode);
        this.gainNode.connect(this.audioContext.destination);
        this.isInitialized = true;
      }
    } catch (e) {
      console.warn('Web Audio API context could not be initialized directly, falling back to standard HTML5 Audio:', e);
    }
  }

  private setupListeners(): void {
    this.audio.addEventListener('timeupdate', () => {
      if (this.onTimeUpdateCallback) {
        this.onTimeUpdateCallback(this.audio.currentTime, this.audio.duration || 0);
      }
    });

    this.audio.addEventListener('durationchange', () => {
      if (this.onTimeUpdateCallback && this.audio.duration) {
        this.onTimeUpdateCallback(this.audio.currentTime, this.audio.duration);
      }
    });

    this.audio.addEventListener('play', () => {
      if (this.onPlayStateChangeCallback) {
        this.onPlayStateChangeCallback(true);
      }
    });

    this.audio.addEventListener('pause', () => {
      if (this.onPlayStateChangeCallback) {
        this.onPlayStateChangeCallback(false);
      }
    });

    this.audio.addEventListener('ended', () => {
      if (this.onPlayStateChangeCallback) {
        this.onPlayStateChangeCallback(false);
      }
      if (this.onEndedCallback) {
        this.onEndedCallback();
      }
    });

    this.audio.addEventListener('error', () => {
      const err = this.audio.error;
      const msg = err ? `Audio playback error (code ${err.code}): ${err.message}` : 'Unknown audio error';
      if (this.onErrorCallback) {
        this.onErrorCallback(msg);
      }
    });
  }

  /**
   * Load and immediately play a track from the backend streaming route.
   */
  public async loadAndPlay(track: Track): Promise<void> {
    this.initContext();

    if (this.audioContext && this.audioContext.state === 'suspended') {
      await this.audioContext.resume();
    }

    const streamUrl = `/api/tracks/${track.id}/stream`;
    this.audio.src = streamUrl;
    this.audio.load();

    try {
      await this.audio.play();
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        console.error('Failed to play audio:', err);
        throw err;
      }
    }
  }

  public async play(): Promise<void> {
    this.initContext();
    if (this.audioContext && this.audioContext.state === 'suspended') {
      await this.audioContext.resume();
    }
    if (this.audio.src) {
      await this.audio.play();
    }
  }

  public pause(): void {
    this.audio.pause();
  }

  public seek(timeInSeconds: number): void {
    if (isFinite(timeInSeconds) && timeInSeconds >= 0) {
      this.audio.currentTime = timeInSeconds;
    }
  }

  public setVolume(volume: number): void {
    const clamped = Math.max(0, Math.min(1, volume));
    this.audio.volume = clamped;
    if (this.gainNode) {
      this.gainNode.gain.value = clamped;
    }
  }

  public getDuration(): number {
    return this.audio.duration || 0;
  }

  public getCurrentTime(): number {
    return this.audio.currentTime || 0;
  }

  public setOnTimeUpdate(cb: (time: number, duration: number) => void): void {
    this.onTimeUpdateCallback = cb;
  }

  public setOnEnded(cb: () => void): void {
    this.onEndedCallback = cb;
  }

  public setOnPlayStateChange(cb: (isPlaying: boolean) => void): void {
    this.onPlayStateChangeCallback = cb;
  }

  public setOnError(cb: (error: string) => void): void {
    this.onErrorCallback = cb;
  }
}

export const audioEngine = AudioEngine.getInstance();

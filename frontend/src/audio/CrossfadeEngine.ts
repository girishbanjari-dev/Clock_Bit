/**
 * AutoMix AI — Equal-Power Crossfade Engine
 *
 * Implements equal-power trigonometric curves to preserve constant perceived loudness:
 *   Gain_A = cos(π * t / 2)
 *   Gain_B = sin(π * t / 2)
 *
 * Position range: -1.0 (Full Deck A) to +1.0 (Full Deck B), with 0.0 at center.
 */

export type CrossfadeCurve = 'equal-power' | 'linear';

export class CrossfadeEngine {
  private gainNodeA: GainNode;
  private gainNodeB: GainNode;
  private context: AudioContext;
  private _position = -1.0; // Starts 100% on Deck A
  private _curve: CrossfadeCurve = 'equal-power';
  private animationFrameId: number | null = null;

  constructor(
    gainNodeA: GainNode,
    gainNodeB: GainNode,
    context: AudioContext
  ) {
    this.gainNodeA = gainNodeA;
    this.gainNodeB = gainNodeB;
    this.context = context;
    this.applyGains();
  }

  public get position(): number {
    return this._position;
  }

  /**
   * Set crossfade position directly (-1.0 to 1.0).
   */
  public setPosition(pos: number): void {
    this._position = Math.max(-1.0, Math.min(1.0, pos));
    this.applyGains();
  }

  private calculateGains(pos: number): { gainA: number; gainB: number } {
    // Normalize position from [-1, 1] to [0, 1] (0 = all A, 1 = all B)
    const t = (pos + 1.0) / 2.0;

    if (this._curve === 'equal-power') {
      const gainA = Math.cos((Math.PI * t) / 2.0);
      const gainB = Math.sin((Math.PI * t) / 2.0);
      return { gainA, gainB };
    } else {
      return { gainA: 1.0 - t, gainB: t };
    }
  }

  private applyGains(): void {
    const { gainA, gainB } = this.calculateGains(this._position);
    const now = this.context.currentTime;
    this.gainNodeA.gain.setTargetAtTime(gainA, now, 0.015);
    this.gainNodeB.gain.setTargetAtTime(gainB, now, 0.015);
  }

  /**
   * Smoothly animate the crossfader from current position to target position over durationSeconds.
   */
  public animateTo(
    targetPosition: number,
    durationSeconds: number,
    onProgress?: (pos: number) => void,
    onComplete?: () => void
  ): void {
    this.cancelAnimation();

    const startPos = this._position;
    const clampedTarget = Math.max(-1.0, Math.min(1.0, targetPosition));
    const distance = clampedTarget - startPos;
    const startTime = performance.now();
    const durationMs = durationSeconds * 1000;

    const step = (currentTime: number) => {
      const elapsed = currentTime - startTime;
      const progress = Math.min(1.0, elapsed / durationMs);

      // Smooth ease-in-out easing
      const easedProgress = progress < 0.5
        ? 2 * progress * progress
        : 1 - Math.pow(-2 * progress + 2, 2) / 2;

      const currentPos = startPos + distance * easedProgress;
      this.setPosition(currentPos);
      if (onProgress) onProgress(currentPos);

      if (progress < 1.0) {
        this.animationFrameId = requestAnimationFrame(step);
      } else {
        this.setPosition(clampedTarget);
        if (onProgress) onProgress(clampedTarget);
        this.animationFrameId = null;
        if (onComplete) onComplete();
      }
    };

    this.animationFrameId = requestAnimationFrame(step);
  }

  public cancelAnimation(): void {
    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
  }
}

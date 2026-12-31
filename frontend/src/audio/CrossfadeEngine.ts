/**
 * AutoMix AI — Equal-Power Crossfade Engine
 *
 * Equal-power trigonometric curves preserve constant perceived loudness:
 *   Gain_A = cos(π * t / 2)
 *   Gain_B = sin(π * t / 2)
 *
 * Position range: -1.0 (Full Deck A) to +1.0 (Full Deck B), with 0.0 at center.
 *
 * Automated fades are scheduled on the Web Audio clock rather than drawn with
 * requestAnimationFrame, which browsers stop in background tabs: the fade has to
 * finish while the listener is looking at something else.
 */

export type CrossfadeCurve = 'equal-power' | 'linear';
/**
 * How the volumes move during an automated fade:
 * - blend: both together, at constant loudness
 * - overlay: a quiet intro comes up early, and the outgoing song holds on longer
 * - cut: the songs swap at once, with edges just soft enough not to click
 */
export type FadeShape = 'blend' | 'overlay' | 'cut';

interface ActiveFade {
  timer: number;
  target: number;
  onProgress?: (pos: number, progress: number) => void;
  onComplete?: () => void;
}

const CURVE_POINTS = 128;
const PROGRESS_INTERVAL_MS = 50;
const CUT_SECONDS = 0.03;
/** Parts of an overlay in which the incoming song rises and the outgoing one falls. */
const OVERLAY_RISE = [0.08, 0.4] as const;
const OVERLAY_FALL = [0.5, 1] as const;

const portion = (t: number, [from, to]: readonly [number, number]) =>
  Math.min(1, Math.max(0, (t - from) / (to - from)));

function easeInOut(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

export class CrossfadeEngine {
  private gainNodeA: GainNode;
  private gainNodeB: GainNode;
  private context: AudioContext;
  private _position = -1.0; // Starts 100% on Deck A
  private _curve: CrossfadeCurve = 'equal-power';
  private fade: ActiveFade | null = null;

  constructor(gainNodeA: GainNode, gainNodeB: GainNode, context: AudioContext) {
    this.gainNodeA = gainNodeA;
    this.gainNodeB = gainNodeB;
    this.context = context;
    this.applyGains();
  }

  public get position(): number {
    return this._position;
  }

  public setCurve(curve: CrossfadeCurve): void {
    this._curve = curve;
    if (!this.fade) this.applyGains();
  }

  /**
   * Set crossfade position directly (-1.0 to 1.0), stopping any running fade.
   */
  public setPosition(pos: number): void {
    this.cancelAnimation();
    this._position = Math.max(-1.0, Math.min(1.0, pos));
    this.applyGains();
  }

  private calculateGains(pos: number): { gainA: number; gainB: number } {
    // Normalize position from [-1, 1] to [0, 1] (0 = all A, 1 = all B)
    const t = (pos + 1.0) / 2.0;

    if (this._curve === 'equal-power') {
      return { gainA: Math.cos((Math.PI * t) / 2.0), gainB: Math.sin((Math.PI * t) / 2.0) };
    }
    return { gainA: 1.0 - t, gainB: t };
  }

  private applyGains(): void {
    const { gainA, gainB } = this.calculateGains(this._position);
    const now = this.context.currentTime;
    this.gainNodeA.gain.setTargetAtTime(gainA, now, 0.015);
    this.gainNodeB.gain.setTargetAtTime(gainB, now, 0.015);
  }

  /**
   * Fade from the current position to the target over durationSeconds.
   * Progress follows the audio clock, so suspending the context pauses the fade.
   */
  public animateTo(
    targetPosition: number,
    durationSeconds: number,
    onProgress?: (pos: number, progress: number) => void,
    onComplete?: () => void,
    shape: FadeShape = 'blend'
  ): void {
    this.cancelAnimation();

    const startPos = this._position;
    const target = Math.max(-1.0, Math.min(1.0, targetPosition));
    const duration = Math.max(0.05, durationSeconds);
    const startTime = this.context.currentTime;
    const positionAt = (t: number) =>
      startPos + (target - startPos) * (shape === 'cut' ? Math.min(1, (t * duration) / CUT_SECONDS) : easeInOut(t));

    const curveLength = shape === 'cut' ? Math.min(CUT_SECONDS, duration) : duration;
    const curveA = new Float32Array(CURVE_POINTS);
    const curveB = new Float32Array(CURVE_POINTS);
    for (let i = 0; i < CURVE_POINTS; i++) {
      const progress = ((i / (CURVE_POINTS - 1)) * curveLength) / duration;
      let { gainA, gainB } = this.calculateGains(positionAt(progress));
      if (shape === 'overlay') {
        const rising = Math.sin((Math.PI / 2) * portion(progress, OVERLAY_RISE));
        const falling = Math.cos((Math.PI / 2) * portion(progress, OVERLAY_FALL));
        [gainA, gainB] = target > 0 ? [falling, rising] : [rising, falling];
      }
      curveA[i] = gainA;
      curveB[i] = gainB;
    }
    this.clearGainAutomation();
    this.gainNodeA.gain.setValueCurveAtTime(curveA, startTime, curveLength);
    this.gainNodeB.gain.setValueCurveAtTime(curveB, startTime, curveLength);

    const timer = window.setInterval(() => {
      const progress = Math.min(1.0, (this.context.currentTime - startTime) / duration);
      if (progress >= 1.0) {
        this.finish();
        return;
      }
      this._position = positionAt(progress);
      onProgress?.(this._position, progress);
    }, PROGRESS_INTERVAL_MS);

    this.fade = { timer, target, onProgress, onComplete };
  }

  /** Jump a running fade straight to its end. */
  public finish(): void {
    const fade = this.fade;
    if (!fade) return;
    this.setPosition(fade.target);
    fade.onProgress?.(fade.target, 1);
    fade.onComplete?.();
  }

  /** Stop a running fade without completing it. */
  public cancelAnimation(): void {
    if (!this.fade) return;
    clearInterval(this.fade.timer);
    this.fade = null;
    this.clearGainAutomation();
  }

  private clearGainAutomation(): void {
    this.gainNodeA.gain.cancelScheduledValues(0);
    this.gainNodeB.gain.cancelScheduledValues(0);
  }
}

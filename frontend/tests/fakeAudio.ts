/** Stand-ins for the parts of Web Audio that the engine schedules on. */

interface Event {
  type: 'set' | 'linear' | 'exponential' | 'target' | 'curve';
  value: number;
  time: number;
  curve?: Float32Array;
  duration?: number;
}

/** Records automation, and works out the value at any time as a browser would. */
export class FakeParam {
  value: number;
  events: Event[] = [];

  constructor(value = 0) {
    this.value = value;
  }

  private add(event: Event) {
    this.events.push(event);
    this.events.sort((a, b) => a.time - b.time);
  }
  setValueAtTime(value: number, time: number) {
    this.add({ type: 'set', value, time });
  }
  linearRampToValueAtTime(value: number, time: number) {
    this.add({ type: 'linear', value, time });
  }
  exponentialRampToValueAtTime(value: number, time: number) {
    if (value <= 0) throw new RangeError('exponential ramps cannot reach zero');
    this.add({ type: 'exponential', value, time });
  }
  setTargetAtTime(value: number, time: number) {
    this.add({ type: 'target', value, time });
  }
  setValueCurveAtTime(curve: Float32Array, time: number, duration: number) {
    if (this.events.some((e) => e.time > time && e.time < time + duration)) throw new Error('curves cannot overlap');
    this.add({ type: 'curve', value: curve[curve.length - 1], time, curve, duration });
  }
  cancelScheduledValues(from: number) {
    this.events = this.events.filter((e) => e.time < from);
  }

  at(time: number): number {
    let value = this.value;
    let since = 0;
    for (const e of this.events) {
      if ((e.type === 'linear' || e.type === 'exponential') && e.time > time) {
        const share = (time - since) / (e.time - since);
        return e.type === 'linear' ? value + (e.value - value) * share : value * (e.value / value) ** share;
      }
      if (e.time > time) break;
      if (e.curve && time < e.time + e.duration!) {
        return e.curve[Math.round(((time - e.time) / e.duration!) * (e.curve.length - 1))];
      }
      value = e.value;
      since = e.time;
    }
    return value;
  }
}

export class FakeNode {
  gain = new FakeParam(1);
  frequency = new FakeParam(350);
  Q = new FakeParam(1);
  delayTime = new FakeParam(0);
  type = '';
  outputs: FakeNode[] = [];
  connect(target: FakeNode) {
    this.outputs.push(target);
  }
}

export class FakeContext {
  currentTime = 0;
  createGain = () => new FakeNode();
  createBiquadFilter = () => new FakeNode();
  createDelay = () => new FakeNode();
}

/** Timers and clocks that move only when told to. */
export class FakeClock {
  now = 0;
  private timers = new Map<number, { every: number; next: number; run: () => void }>();
  private nextId = 1;

  install() {
    const setTimer = (run: () => void, every: number) => {
      this.timers.set(this.nextId, { every, next: this.now + every, run });
      return this.nextId++;
    };
    const clearTimer = (id: number) => this.timers.delete(id);
    Object.assign(globalThis, { window: { setInterval: setTimer, clearInterval: clearTimer }, clearInterval: clearTimer });
    performance.now = () => this.now;
  }

  get running() {
    return this.timers.size;
  }

  /** @param step Called for every millisecond that passes. */
  advance(ms: number, step?: (ms: number) => void) {
    for (let i = 0; i < ms; i++) {
      this.now++;
      step?.(1);
      for (const timer of [...this.timers.values()]) {
        if (this.now < timer.next) continue;
        timer.next += timer.every;
        timer.run();
      }
    }
  }
}

import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { BeatLock } from '../src/audio/BeatLock.ts';
import { CrossfadeEngine } from '../src/audio/CrossfadeEngine.ts';
import { DeckEffects } from '../src/audio/DeckEffects.ts';
import { EQProcessor } from '../src/audio/EQProcessor.ts';
import { FakeClock, FakeContext, FakeNode } from './fakeAudio.ts';

let clock: FakeClock;
let context: FakeContext;

beforeEach(() => {
  clock = new FakeClock();
  clock.install();
  context = new FakeContext();
});

function crossfader() {
  const [a, b] = [new FakeNode(), new FakeNode()];
  const engine = new CrossfadeEngine(a as never, b as never, context as never);
  return { engine, a, b };
}

const near = (actual: number, expected: number, tolerance: number, what = '') =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${what} ${actual} is not ${expected}`);

// ── Crossfader ───────────────────────────────────────────────────────────────

test('a blend keeps the loudness even, and hands over completely', () => {
  const { engine, a, b } = crossfader();
  engine.animateTo(1, 10);
  for (let t = 0; t < 10; t += 0.25) near(a.gain.at(t) ** 2 + b.gain.at(t) ** 2, 1, 0.01, `power at ${t}`);
  near(a.gain.at(0), 1, 0.001);
  near(a.gain.at(9.99), 0, 0.02);
  near(b.gain.at(9.99), 1, 0.001);
});

test('an overlay brings a quiet intro up while the first song holds on', () => {
  for (const target of [1, -1] as const) {
    const { engine, a, b } = crossfader();
    engine.setPosition(-target);
    engine.animateTo(target, 10, undefined, undefined, 'overlay');
    const [outgoing, incoming] = target === 1 ? [a, b] : [b, a];
    assert.equal(incoming.gain.at(0.7), 0);
    near(outgoing.gain.at(4.5), 1, 0.001);
    near(incoming.gain.at(4.5), 1, 0.01);
    near(outgoing.gain.at(9.99), 0, 0.03);
  }
});

test('a cut swaps the songs within a few hundredths of a second, without a click', () => {
  const { engine, a, b } = crossfader();
  engine.animateTo(1, 1, undefined, undefined, 'cut');
  near(a.gain.at(0.015), Math.SQRT1_2, 0.05);
  near(a.gain.at(0.05), 0, 0.001);
  near(b.gain.at(0.05), 1, 0.001);
});

test('progress is reported, and completion happens once', () => {
  const { engine } = crossfader();
  const seen: number[] = [];
  let completed = 0;
  engine.animateTo(1, 2, (_, progress) => seen.push(progress), () => completed++);
  clock.advance(3000, (ms) => (context.currentTime += ms / 1000));
  assert.equal(completed, 1);
  assert.equal(seen.at(-1), 1);
  assert.deepEqual(seen, [...seen].sort((x, y) => x - y));
  assert.equal(engine.position, 1);
  assert.equal(clock.running, 0);
});

test('a fade can be finished early or abandoned', () => {
  const { engine } = crossfader();
  let completed = 0;
  engine.animateTo(1, 10, undefined, () => completed++);
  engine.finish();
  assert.deepEqual([engine.position, completed, clock.running], [1, 1, 0]);
  engine.animateTo(-1, 10, undefined, () => completed++);
  engine.cancelAnimation();
  clock.advance(500, (ms) => (context.currentTime += ms / 1000));
  assert.deepEqual([completed, clock.running], [1, 0]);
});

// ── EQ and effects ───────────────────────────────────────────────────────────

test('EQ moves ramp between points, and a manual change takes over', () => {
  const eq = new EQProcessor(context as never);
  const low = (eq.lowFilter as unknown as FakeNode).gain;
  eq.automate([
    { time: 0, bands: { low: -24, mid: 0, high: 0 } },
    { time: 4, bands: { low: -24, mid: 0, high: 0 } },
    { time: 5, bands: { low: 0, mid: 0, high: 0 } },
  ]);
  assert.equal(low.at(3), -24);
  near(low.at(4.5), -12, 0.01);
  assert.equal(low.at(6), 0);
  context.currentTime = 2;
  eq.setLow(-99);
  assert.equal(low.at(10), -40);
  eq.reset();
  assert.deepEqual(eq.getValues(), { low: 0, mid: 0, high: 0 });
});

test('the filter sweeps and then lets everything through again', () => {
  const effects = new DeckEffects(context as never);
  const { frequency } = effects.input as unknown as FakeNode;
  assert.equal(frequency.value, 10);
  effects.sweep([{ time: 0, hz: 10 }, { time: 8, hz: 2560 }]);
  near(frequency.at(4), 160, 0.5);
  effects.reset();
  assert.equal(frequency.at(20), 10);
});

test('the echo is fed only while it is open, and its repeats fade', () => {
  const effects = new DeckEffects(context as never);
  const input = effects.echoInput as unknown as FakeNode;
  assert.equal(input.gain.value, 0);
  effects.openEcho({ delay: 0.4 });
  assert.equal(input.gain.at(1), 1);
  context.currentTime = 1;
  effects.closeEcho();
  assert.equal(input.gain.at(2), 0);
  const [delay] = input.outputs;
  assert.equal(delay.delayTime.at(1), 0.4);
  const feedback = delay.outputs[0].outputs.find((n) => n.outputs.includes(delay))!;
  assert.ok(feedback.gain.value < 0.8, 'an echo that feeds itself too much never ends');
});

// ── Beat lock ────────────────────────────────────────────────────────────────

/** A deck whose seeks land late, as an audio element's do. */
class FakeDeck {
  isPlaying = true;
  playbackRate = 1;
  currentTime: number;
  seeks = 0;
  audio = { seeking: false };
  private readonly seekDelay: number;
  constructor(currentTime: number, seekDelay = 0) {
    this.currentTime = currentTime;
    this.seekDelay = seekDelay;
  }
  setPlaybackRate(rate: number) {
    this.playbackRate = rate;
  }
  seek(time: number) {
    this.seeks++;
    this.currentTime = time - this.seekDelay;
  }
  run(ms: number) {
    if (this.isPlaying) this.currentTime += (ms / 1000) * this.playbackRate;
  }
}

test('decks are brought onto the beat, and stay there while the tempo glides', () => {
  const outgoing = new FakeDeck(98.5);
  const incoming = new FakeDeck(4.9, 0.07);
  const lock = new BeatLock(outgoing as never, incoming as never, { outgoingBpm: 128, incomingBpm: 120 }, 100, 5);
  const run = (ms: number) => clock.advance(ms, (step) => (outgoing.run(step), incoming.run(step)));

  run(1500);
  near(lock.offset, 0, 0.015, 'offset before it is heard');
  assert.ok(incoming.seeks >= 1 && incoming.seeks <= 5);
  near(incoming.playbackRate, 128 / 120, 0.03);

  lock.silent = false;
  const seeks = incoming.seeks;
  for (let i = 0; i <= 100; i++) {
    lock.progress = i / 100;
    run(80);
    near(lock.offset, 0, 0.012, `offset at ${i}%`);
  }
  assert.equal(incoming.seeks, seeks, 'nothing may jump once it can be heard');
  near(outgoing.playbackRate, 120 / 128, 0.001);
  near(incoming.playbackRate, 1, 0.01);
  lock.stop();
  assert.equal(clock.running, 0);
});

test('a slip that can be heard is corrected gently', () => {
  const [outgoing, incoming] = [new FakeDeck(100), new FakeDeck(5.05)];
  const lock = new BeatLock(outgoing as never, incoming as never, { outgoingBpm: 120, incomingBpm: 120 }, 100, 5);
  lock.silent = false;
  let slowest = 1;
  clock.advance(8000, (ms) => {
    outgoing.run(ms);
    incoming.run(ms);
    slowest = Math.min(slowest, incoming.playbackRate);
  });
  assert.equal(incoming.seeks, 0);
  assert.ok(slowest >= 0.975, `slowed to ${slowest}`);
  near(lock.offset, 0, 0.005);
});

test('the incoming song carries on when the outgoing one runs out', () => {
  const [outgoing, incoming] = [new FakeDeck(100), new FakeDeck(5)];
  const lock = new BeatLock(outgoing as never, incoming as never, { outgoingBpm: 128, incomingBpm: 120 }, 100, 5);
  lock.silent = false;
  outgoing.isPlaying = false;
  lock.progress = 1;
  clock.advance(1000, (ms) => incoming.run(ms));
  assert.equal(incoming.playbackRate, 1);
  assert.equal(incoming.seeks, 0);
});

test('while a song is held on a loop, the next one stays at its tempo', () => {
  const [outgoing, incoming] = [new FakeDeck(100), new FakeDeck(5)];
  const sync = { outgoingBpm: 126, incomingBpm: 120, hold: true };
  const lock = new BeatLock(outgoing as never, incoming as never, sync, 100, 5);
  const run = (ms: number) => clock.advance(ms, (step) => (outgoing.run(step), incoming.run(step)));
  run(500);
  lock.silent = false;
  lock.progress = 0.6;
  run(1000);
  assert.equal(outgoing.playbackRate, 1);
  near(incoming.playbackRate, 1.05, 0.01);
  // The file has come to its end, but its loop goes on
  outgoing.isPlaying = false;
  run(1000);
  near(incoming.playbackRate, 1.05, 0.001);
  lock.stop();
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PeakLimiter } from '../src/audio/limiter.worklet.js';

const RATE = 48000;
const CEILING = 10 ** (-1 / 20);

/** Run a stereo signal through the limiter in worklet-sized blocks. */
function run(signal: (i: number) => [number, number], seconds: number): Float32Array[] {
  const limiter = new PeakLimiter(RATE);
  const frames = Math.floor((RATE * seconds) / 128) * 128;
  const result = [new Float32Array(frames), new Float32Array(frames)];
  for (let at = 0; at < frames; at += 128) {
    const input = [new Float32Array(128), new Float32Array(128)];
    for (let i = 0; i < 128; i++) [input[0][i], input[1][i]] = signal(at + i);
    limiter.process(input, [result[0].subarray(at, at + 128), result[1].subarray(at, at + 128)]);
  }
  return result;
}

const peak = (samples: Float32Array) => samples.reduce((max, v) => Math.max(max, Math.abs(v)), 0);

test('nothing gets past the ceiling, however sudden', () => {
  let seed = 7;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  const [left, right] = run((i) => {
    const burst = i % 9000 < 40 ? 4 : 0.8;
    return [random() * burst, random() * 3];
  }, 3);
  assert.ok(peak(left) <= CEILING + 1e-6, `left ${peak(left)}`);
  assert.ok(peak(right) <= CEILING + 1e-6, `right ${peak(right)}`);
});

test('quiet sound passes unchanged, only delayed by the look-ahead', () => {
  const tone = (i: number) => 0.5 * Math.sin((2 * Math.PI * 440 * i) / RATE);
  const [left] = run((i) => [tone(i), tone(i)], 0.5);
  const delay = Math.round(RATE * 0.005);
  for (let i = delay; i < left.length; i++) assert.ok(Math.abs(left[i] - tone(i - delay)) < 1e-6);
});

test('the level recovers after a peak, without a jump', () => {
  const [left] = run((i) => (i === 10000 ? [3, 3] : [0.5, 0.5]), 1.5);
  for (let i = 1000; i < left.length; i++) {
    const isPeak = Math.abs(i - 10240) <= 1;
    if (!isPeak) assert.ok(Math.abs(left[i] - left[i - 1]) < 0.005, `jump at ${i}`);
  }
  assert.ok(left[left.length - 1] > 0.499);
});

test('a missing channel is treated as silence', () => {
  const limiter = new PeakLimiter(RATE);
  const output = [new Float32Array(128), new Float32Array(128)];
  limiter.process([], output);
  assert.equal(peak(output[0]), 0);
});

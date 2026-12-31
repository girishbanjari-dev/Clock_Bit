import assert from 'node:assert/strict';
import { test } from 'node:test';
import { beatsBetween } from '../src/utils/drawWaveform.ts';
import { transitionLabel } from '../src/utils/format.ts';
import { inTempoRange, keysFit, temposFit } from '../src/utils/libraryFilter.ts';
import { OVERSCAN, visibleRange } from '../src/utils/visibleRange.ts';

test('keys fit when equal, relative, or one step apart', () => {
  assert.ok(keysFit('8B (C Maj)', '8B'));
  assert.ok(keysFit('8B', '8A'));
  assert.ok(keysFit('12A', '1A'));
  assert.ok(keysFit('8B', '7B'));
  assert.ok(!keysFit('8B', '7A'));
  assert.ok(!keysFit('8B', '10B'));
  assert.ok(!keysFit('8B', null));
  assert.ok(!keysFit(undefined, 'unknown'));
});

test('tempos fit directly or in half and double time', () => {
  assert.ok(temposFit(120, 130));
  assert.ok(temposFit(140, 71));
  assert.ok(temposFit(70, 141));
  assert.ok(!temposFit(100, 130));
  assert.ok(!temposFit(100, null));
});

test('tempo ranges do not overlap, and leave out songs without a tempo', () => {
  assert.ok(inTempoRange({ bpm: 90 }, 'medium') && !inTempoRange({ bpm: 90 }, 'slow'));
  assert.ok(inTempoRange({ bpm: null }, 'any') && !inTempoRange({ bpm: null }, 'slow'));
});

test('beats are numbered from the downbeat, in both directions', () => {
  const beats = beatsBetween([{ start: 0, end: 100, bpm: 120, downbeat: 10 }], 7.9, 10.6);
  assert.deepEqual(
    beats.map((b) => [Math.round(b.time * 10) / 10, b.downbeat]),
    [[8, true], [8.5, false], [9, false], [9.5, false], [10, true], [10.5, false]]
  );
});

test('beats stay inside their grid', () => {
  const grids = [
    { start: 0, end: 1, bpm: 60, downbeat: 0 },
    { start: 5, end: 6, bpm: 120, downbeat: 5 },
  ];
  assert.deepEqual(beatsBetween(grids, 0, 10).map((b) => b.time), [0, 1, 5, 5.5, 6]);
});

test('transition names cover older history', () => {
  assert.equal(transitionLabel('echo'), 'Echo out');
  assert.equal(transitionLabel('energy_drop'), 'Energy drop');
  assert.equal(transitionLabel(null), 'Mix');
});

test('only rows on screen are drawn, with some to spare', () => {
  assert.deepEqual(visibleRange(2000, 50, 0, 600), { start: 0, end: 13 + OVERSCAN });
  assert.deepEqual(visibleRange(2000, 50, 5000, 600), { start: 100 - OVERSCAN, end: 113 + OVERSCAN });
});

test('rows stay in range above, below, and past the end of the list', () => {
  assert.deepEqual(visibleRange(2000, 50, -900, 600), { start: 0, end: 1 + OVERSCAN });
  assert.equal(visibleRange(2000, 50, 99999, 600).end, 2000);
  assert.deepEqual(visibleRange(3, 50, 99999, 600), { start: 0, end: 3 });
  assert.deepEqual(visibleRange(0, 50, 0, 600), { start: 0, end: 0 });
});

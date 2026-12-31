import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatBytes, plural } from '../src/utils/format.ts';
import { scanSummary } from '../src/utils/scanSummary.ts';

const scan = {
  running: false, done: 0, total: 0, added: 0, linked: 0, unsupported: 0, unreadable: 0, too_long: 0,
};

test('counts and sizes read naturally', () => {
  assert.equal(plural(1, 'copy'), '1 copy');
  assert.equal(plural(2, 'copy'), '2 copies');
  assert.equal(plural(3, 'song'), '3 songs');
  assert.equal(formatBytes(3.24e9), '3.2 GB');
  assert.equal(formatBytes(45_600_000), '46 MB');
});

test('a scan says what it is doing, and what it left out', () => {
  assert.equal(scanSummary(scan), null);
  assert.equal(scanSummary({ ...scan, running: true }), 'Looking for songs');
  assert.equal(scanSummary({ ...scan, running: true, done: 4, total: 9 }), 'Reading song 5 of 9');
  assert.equal(scanSummary({ ...scan, running: true, done: 9, total: 9 }), 'Reading song 9 of 9');
  assert.equal(scanSummary({ ...scan, total: 9 }), 'Everything is up to date.');
  const text = scanSummary({ ...scan, total: 9, added: 1, linked: 2, unsupported: 3 })!;
  assert.match(text, /Added 1 song\. 2 songs you already had now play .* Left out 3 files .* M4A/);
});

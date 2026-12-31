import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fitBlend } from '../src/audio/fitBlend.ts';
import type { TransitionPlan } from '../src/types/index.ts';

const flat = { low: 0, mid: 0, high: 0 };

/** 120 BPM, so a bar lasts two seconds. */
function plan(patch: Partial<TransitionPlan> = {}): TransitionPlan {
  return {
    transition_type: 'filter',
    fade_shape: 'overlay',
    beat_matched: true,
    beats: 32,
    outgoing_bpm: 120,
    incoming_bpm: 120,
    duration: 16,
    outgoing_start_cue: 180,
    incoming_start_cue: 0.5,
    eq_automation: [{ time_offset: 8, deck_a: flat, deck_b: flat }],
    filter_automation: [{ time_offset: 16, deck_a: 2500, deck_b: 10 }],
    echo: null,
    ...patch,
  } as TransitionPlan;
}

const echo = plan({
  transition_type: 'echo',
  beat_matched: false,
  beats: null,
  incoming_bpm: null,
  duration: 1,
  filter_automation: [],
  echo: { delay: 0.375, lead: 0.5 },
});

test('on time, the plan is played as it is', () => {
  const blend = fitBlend(plan(), 8, 178.5, 21.5);
  assert.equal(blend.duration, 16);
  assert.equal(blend.sync?.outgoingCue, 180);
  assert.equal(blend.filterAutomation?.length, 1);
});

test('arriving late starts on the next bar with fewer beats', () => {
  const blend = fitBlend(plan(), 8, 183, 17);
  assert.equal(blend.sync?.outgoingCue, 184);
  assert.equal(blend.duration, 12);
  assert.equal(blend.eqAutomation?.[0].time_offset, 6);
  assert.equal(blend.filterAutomation?.[0].time_offset, 12);
});

test('with too little left it becomes a plain fade that fits', () => {
  const blend = fitBlend(plan(), 8, 194, 5);
  assert.equal(blend.sync, undefined);
  assert.equal(blend.filterAutomation, undefined);
  assert.equal(blend.duration, 5);
});

test('starting early by hand uses the next bar of the running song', () => {
  const blend = fitBlend(plan(), 8, 61, 139);
  assert.equal(blend.sync?.outgoingCue, 62);
  assert.equal(blend.duration, 16);
});

test('an echo keeps both songs at their own speed', () => {
  const blend = fitBlend(echo, 8, 178.5, 21.5);
  assert.deepEqual(blend.echo, { delay: 0.375, lead: 0.5 });
  assert.equal(blend.sync?.outgoingBpm, blend.sync?.incomingBpm);
});

test('an echo without room left falls back to a fade', () => {
  const blend = fitBlend(echo, 8, 199, 1);
  assert.equal(blend.echo, undefined);
  assert.equal(blend.duration, 1);
});

test('skipping fades at once and quickly', () => {
  for (const p of [plan(), echo]) {
    const blend = fitBlend(p, 8, 60, 140, 4);
    assert.equal(blend.sync, undefined);
    assert.equal(blend.echo, undefined);
    assert.equal(blend.duration, 4);
    assert.equal(blend.shape, 'blend');
  }
});

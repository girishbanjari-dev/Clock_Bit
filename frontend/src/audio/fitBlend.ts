/**
 * AutoMix AI — Turns a transition plan into what to play right now.
 *
 * Plans assume the song is left to run to its cue. Listeners also seek past it,
 * skip, or start a mix by hand, so the plan is moved to the next bar line, or
 * shortened to what is left of the song.
 */

import type { TransitionPlan } from '../types';
import type { TransitionRequest } from './BeatSynchronizer';

/** Head start for lining the beats up before the blend is heard. */
export const LOCK_SECONDS = 1.5;
const FEWEST_BEATS = 8;

/** Bars to move a cue by, so it lies ahead of the current position. */
function barsToWait(cue: number, bar: number, position: number): number {
  const early = cue - position;
  const onTime = early >= -0.1 && early <= LOCK_SECONDS + 1;
  return onTime ? 0 : Math.ceil((position + 0.2 - cue) / bar);
}

function moveEchoToNextBar(plan: TransitionPlan, position: number, remaining: number): TransitionRequest | null {
  const { echo, outgoing_bpm, outgoing_start_cue } = plan;
  if (!echo || !outgoing_bpm) return null;

  const bar = 240 / outgoing_bpm;
  const outgoingCue = outgoing_start_cue + barsToWait(outgoing_start_cue, bar, position) * bar;
  if (outgoingCue + plan.duration > position + remaining) return null;
  return {
    duration: plan.duration,
    shape: 'cut',
    incomingCue: plan.incoming_start_cue,
    echo,
    // Equal tempos: both songs run at their own speed, and only the entry is timed
    sync: { outgoingBpm: outgoing_bpm, incomingBpm: outgoing_bpm, outgoingCue },
  };
}

function moveToNextBar(plan: TransitionPlan, position: number): TransitionRequest | null {
  const { beat_matched, beats, outgoing_bpm, incoming_bpm, outgoing_start_cue } = plan;
  if (!beat_matched || !beats || !outgoing_bpm || !incoming_bpm) return null;

  const bar = 240 / outgoing_bpm;
  const bars = barsToWait(outgoing_start_cue, bar, position);
  // Starting late means fewer beats, so the blend still ends with the song
  const beatsLeft = beats - 4 * Math.max(0, bars);
  if (beatsLeft < FEWEST_BEATS) return null;

  const scale = beatsLeft / beats;
  return {
    duration: plan.duration * scale,
    shape: plan.fade_shape,
    incomingCue: plan.incoming_start_cue,
    eqAutomation: plan.eq_automation.map((p) => ({ ...p, time_offset: p.time_offset * scale })),
    filterAutomation: plan.filter_automation.map((p) => ({ ...p, time_offset: p.time_offset * scale })),
    sync: {
      outgoingBpm: outgoing_bpm,
      incomingBpm: incoming_bpm,
      outgoingCue: outgoing_start_cue + bars * bar,
    },
  };
}

/**
 * @param position Where the outgoing song is now, in seconds.
 * @param remaining How much of it is left, in seconds.
 * @param loopPiece The bars a song is held on, if the plan has a loop and they have loaded.
 * @param quick Set when skipping: fade right away, for at most this long.
 */
function holdOnLoop(
  plan: TransitionPlan,
  position: number,
  remaining: number,
  piece: AudioBuffer
): TransitionRequest | null {
  const { loop, outgoing_bpm, incoming_bpm, outgoing_start_cue } = plan;
  if (!loop || !outgoing_bpm || !incoming_bpm) return null;

  const bar = 240 / outgoing_bpm;
  const outgoingCue = outgoing_start_cue + barsToWait(outgoing_start_cue, bar, position) * bar;
  // The loop goes on after the song itself has ended, but has to start before that
  if (outgoingCue + 0.1 > position + remaining) return null;
  return {
    duration: plan.duration,
    shape: plan.fade_shape,
    incomingCue: plan.incoming_start_cue,
    loop: piece,
    eqAutomation: plan.eq_automation,
    filterAutomation: plan.filter_automation,
    sync: { outgoingBpm: outgoing_bpm, incomingBpm: incoming_bpm, outgoingCue, hold: true },
  };
}

export function fitBlend(
  plan: TransitionPlan | null,
  fallbackDuration: number,
  position: number,
  remaining: number,
  quick?: number,
  loopPiece?: AudioBuffer | null
): TransitionRequest {
  if (plan && quick === undefined) {
    const held = loopPiece ? holdOnLoop(plan, position, remaining, loopPiece) : null;
    if (held) return held;
    const timed = moveToNextBar(plan, position) ?? moveEchoToNextBar(plan, position, remaining);
    if (timed) return timed;
  }

  // An echo-out is too short to serve as a plain fade
  const planned = plan && !plan.echo ? plan.duration : fallbackDuration;
  const duration = Math.max(
    0.5,
    Math.min(planned, quick ?? Infinity, remaining > 0 ? remaining : Infinity)
  );
  const scale = duration / planned;
  return {
    duration,
    shape: plan && !plan.echo && quick === undefined ? plan.fade_shape : 'blend',
    incomingCue: plan?.incoming_start_cue,
    eqAutomation: plan?.eq_automation.map((p) => ({ ...p, time_offset: p.time_offset * scale })),
  };
}

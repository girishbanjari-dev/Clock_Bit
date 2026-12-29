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

function moveToNextBar(plan: TransitionPlan, position: number): TransitionRequest | null {
  const { beat_matched, beats, outgoing_bpm, incoming_bpm, outgoing_start_cue } = plan;
  if (!beat_matched || !beats || !outgoing_bpm || !incoming_bpm) return null;

  const bar = 240 / outgoing_bpm;
  const early = outgoing_start_cue - position;
  const onTime = early >= -0.1 && early <= LOCK_SECONDS + 1;
  const bars = onTime ? 0 : Math.ceil((position + 0.2 - outgoing_start_cue) / bar);
  // Starting late means fewer beats, so the blend still ends with the song
  const beatsLeft = beats - 4 * Math.max(0, bars);
  if (beatsLeft < FEWEST_BEATS) return null;

  const scale = beatsLeft / beats;
  return {
    duration: plan.duration * scale,
    incomingCue: plan.incoming_start_cue,
    eqAutomation: plan.eq_automation.map((p) => ({ ...p, time_offset: p.time_offset * scale })),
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
 * @param quick Set when skipping: fade right away, for at most this long.
 */
export function fitBlend(
  plan: TransitionPlan | null,
  fallbackDuration: number,
  position: number,
  remaining: number,
  quick?: number
): TransitionRequest {
  const matched = plan && quick === undefined ? moveToNextBar(plan, position) : null;
  if (matched) return matched;

  const planned = plan?.duration ?? fallbackDuration;
  const duration = Math.max(
    0.5,
    Math.min(planned, quick ?? Infinity, remaining > 0 ? remaining : Infinity)
  );
  const scale = duration / planned;
  return {
    duration,
    incomingCue: plan?.incoming_start_cue,
    eqAutomation: plan?.eq_automation.map((p) => ({ ...p, time_offset: p.time_offset * scale })),
  };
}

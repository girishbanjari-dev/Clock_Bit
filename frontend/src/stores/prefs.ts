/** Listening and mixing preferences, remembered between visits. */

import type { CrossfadeCurve } from '../audio/CrossfadeEngine';
import type { MixingStyle, PlayerMode, ShuffleSettings } from '../types';

export interface Preferences {
  volume: number;
  mode: PlayerMode;
  /** Let AutoMix choose the blend length for each pair of songs. */
  autoDuration: boolean;
  transitionDuration: number;
  bassManagement: boolean;
  vocalProtection: boolean;
  beatMatching: boolean;
  /** Play every song at a similar loudness. */
  evenLoudness: boolean;
  mixingStyle: MixingStyle;
  crossfadeCurve: CrossfadeCurve;
}

const PREFS_KEY = 'automix_preferences';
const SHUFFLE_KEY = 'automix_shuffle_settings';

const DEFAULT_PREFERENCES: Preferences = {
  volume: 0.75,
  mode: 'smart-mix',
  autoDuration: true,
  transitionDuration: 8,
  bassManagement: true,
  vocalProtection: true,
  beatMatching: true,
  evenLoudness: true,
  mixingStyle: 'balanced',
  crossfadeCurve: 'equal-power',
};

const DEFAULT_SHUFFLE_SETTINGS: ShuffleSettings = {
  max_bpm_diff: 15,
  max_tempo_adjustment_pct: 8,
  harmonic_preference: 'flexible',
  energy_preference: 'balanced',
  recent_exclusion_count: 5,
  transition_duration: 8,
  diversity_level: 'balanced',
};

function load<T extends object>(key: string, defaults: T): T {
  try {
    return { ...defaults, ...JSON.parse(localStorage.getItem(key) ?? '{}') };
  } catch {
    return defaults;
  }
}

function save(key: string, value: object): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage can be full or disabled; preferences then last for this visit only
  }
}

export const loadPreferences = () => load(PREFS_KEY, DEFAULT_PREFERENCES);
export const loadShuffleSettings = () => load(SHUFFLE_KEY, DEFAULT_SHUFFLE_SETTINGS);
export const saveShuffleSettings = (settings: ShuffleSettings) => save(SHUFFLE_KEY, settings);

export function savePreferences(source: Preferences): void {
  const keys = Object.keys(DEFAULT_PREFERENCES) as (keyof Preferences)[];
  save(PREFS_KEY, Object.fromEntries(keys.map((key) => [key, source[key]])));
}

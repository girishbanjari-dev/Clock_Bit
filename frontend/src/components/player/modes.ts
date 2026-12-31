import type { PlayerMode } from '../../types';

export const PLAYER_MODES: { value: PlayerMode; label: string; desc: string }[] = [
  { value: 'normal', label: 'Normal', desc: 'Songs play one after another, with no blending.' },
  { value: 'assisted', label: 'Assisted', desc: 'Suggests the next song and how to mix it, and waits for your approval.' },
  { value: 'smart-mix', label: 'AutoMix', desc: 'Matches tempo and beat, so each song flows into the next like a DJ set.' },
  { value: 'ai-dj', label: 'AI DJ', desc: 'Like AutoMix, and picks more songs when the queue runs out.' },
];

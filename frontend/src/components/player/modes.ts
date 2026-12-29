import type { PlayerMode } from '../../types';

export const PLAYER_MODES: { value: PlayerMode; label: string }[] = [
  { value: 'normal', label: 'Normal' },
  { value: 'smart-mix', label: 'Smart Mix' },
  { value: 'ai-dj', label: 'AI DJ' },
];

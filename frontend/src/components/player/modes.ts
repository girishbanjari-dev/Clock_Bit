import type { PlayerMode } from '../../types';

export const PLAYER_MODES: { value: PlayerMode; label: string }[] = [
  { value: 'normal', label: 'Normal' },
  { value: 'assisted', label: 'Assisted' },
  { value: 'smart-mix', label: 'AutoMix' },
  { value: 'ai-dj', label: 'AI DJ' },
];

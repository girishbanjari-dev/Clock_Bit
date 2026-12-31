import { ThumbsDown, ThumbsUp } from 'lucide-react';
import { usePlayerStore } from '../../stores/usePlayerStore';
import type { TransitionHistoryItem } from '../../types';
import { IconButton } from '../common/IconButton';

const GOOD = 5;
const BAD = 1;

/** Thumbs up or down for a mix that was played. Pressing the same one again takes it back. */
export function RateMix({ mix }: { mix: TransitionHistoryItem }) {
  const rateMix = usePlayerStore((s) => s.rateMix);
  const name = `${mix.from_track_title} into ${mix.to_track_title}`;
  const rate = (rating: number) => void rateMix(mix.id, mix.user_rating === rating ? null : rating);

  return (
    <span className="inline-flex shrink-0">
      <IconButton label={`Good mix: ${name}`} active={mix.user_rating === GOOD} onClick={() => rate(GOOD)}>
        <ThumbsUp size={15} />
      </IconButton>
      <IconButton label={`Bad mix: ${name}`} active={mix.user_rating === BAD} onClick={() => rate(BAD)}>
        <ThumbsDown size={15} />
      </IconButton>
    </span>
  );
}

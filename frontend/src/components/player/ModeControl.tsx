import { Blend } from 'lucide-react';
import { usePlayerStore } from '../../stores/usePlayerStore';
import { Popover, PopoverOption } from '../common/Popover';
import { PLAYER_MODES } from './modes';

/** How one song leads to the next. */
export function ModeControl() {
  const mode = usePlayerStore((s) => s.mode);
  const setMode = usePlayerStore((s) => s.setMode);
  const current = PLAYER_MODES.find((m) => m.value === mode);

  return (
    <Popover
      label={`Playback mode: ${current?.label}`}
      active={mode !== 'normal'}
      icon={<Blend size={18} />}
      place="right-0"
    >
      {(close) =>
        PLAYER_MODES.map(({ value, label, desc }) => (
          <PopoverOption
            key={value}
            title={label}
            desc={desc}
            selected={mode === value}
            onSelect={() => {
              setMode(value);
              close();
            }}
          />
        ))
      }
    </Popover>
  );
}

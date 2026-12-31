import { useEffect, useRef, useState } from 'react';
import type React from 'react';
import { IconButton } from './IconButton';

interface PopoverProps {
  label: string;
  active?: boolean;
  icon: React.ReactNode;
  /** Tailwind classes that place the panel above the button. */
  place?: string;
  children: React.ReactNode | ((close: () => void) => React.ReactNode);
}

/** A button that opens a small glass panel above it. */
export function Popover({ label, active, icon, place = 'left-1/2 -translate-x-1/2', children }: PopoverProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <IconButton label={label} active={active} aria-expanded={open} onClick={() => setOpen(!open)}>
        {icon}
      </IconButton>
      {open && (
        // The outer element is placed, so that the animation can use the transform of the inner one
        <div className={`absolute bottom-full mb-5 z-50 ${place}`}>
          <div className="liquid liquid-dense rise-in w-72 max-w-[calc(100vw-2rem)] rounded-3xl p-2">
            {typeof children === 'function' ? children(() => setOpen(false)) : children}
          </div>
        </div>
      )}
    </div>
  );
}

interface PopoverOptionProps {
  title: string;
  desc: string;
  selected: boolean;
  onSelect: () => void;
}

export function PopoverOption({ title, desc, selected, onSelect }: PopoverOptionProps) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={`w-full px-3.5 py-2 rounded-2xl text-left transition-colors ${
        selected ? 'glass-clear' : 'hover:bg-white/[0.08]'
      }`}
    >
      <span className="block text-sm font-medium">{title}</span>
      <span className="block text-xs text-zinc-300">{desc}</span>
    </button>
  );
}

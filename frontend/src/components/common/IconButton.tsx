import type React from 'react';

interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** Names the button for screen readers and as a tooltip. */
  label: string;
  active?: boolean;
}

export function IconButton({ label, active, className = '', children, ...rest }: IconButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={active}
      className={`relative inline-flex items-center justify-center w-9 h-9 shrink-0 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
        active ? 'text-indigo-300 bg-indigo-500/15' : 'text-zinc-400 hover:text-white hover:bg-white/[0.07]'
      } ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

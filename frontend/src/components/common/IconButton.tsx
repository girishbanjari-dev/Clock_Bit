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
      className={`relative inline-flex items-center justify-center shrink-0 ${/\bw-/.test(className) ? '' : 'w-9 h-9'} rounded-full transition active:scale-90 disabled:opacity-40 disabled:cursor-not-allowed ${
        active ? 'text-white bg-white/[0.17]' : 'text-zinc-300 hover:text-white hover:bg-white/10'
      } ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

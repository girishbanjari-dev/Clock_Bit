import type React from 'react';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md';
}

const VARIANTS = {
  primary: 'glass-tint text-white hover:brightness-115',
  secondary: 'glass-clear text-white hover:brightness-125',
  ghost: 'text-zinc-300 hover:text-white hover:bg-white/10',
  danger: 'bg-red-500/20 text-red-200 ring-1 ring-inset ring-red-300/25 hover:bg-red-500/30',
};

const SIZES = {
  sm: 'h-8 px-3.5 text-xs',
  md: 'h-10 px-5 text-sm',
};

export function Button({ variant = 'primary', size = 'md', className = '', ...rest }: ButtonProps) {
  return (
    <button
      type="button"
      className={`inline-flex items-center justify-center gap-2 rounded-full font-medium whitespace-nowrap transition active:scale-[0.97] disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100 ${VARIANTS[variant]} ${SIZES[size]} ${className}`}
      {...rest}
    />
  );
}

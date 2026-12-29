import type React from 'react';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md';
}

const VARIANTS = {
  primary: 'gradient-accent text-white hover:brightness-110',
  secondary: 'bg-white/[0.06] border border-white/10 text-white hover:bg-white/10',
  ghost: 'text-zinc-400 hover:text-white hover:bg-white/[0.06]',
  danger: 'bg-red-500/10 text-red-300 border border-red-500/25 hover:bg-red-500/20',
};

const SIZES = {
  sm: 'px-3 py-1.5 text-xs rounded-lg',
  md: 'px-4 py-2 text-sm rounded-xl',
};

export function Button({ variant = 'primary', size = 'md', className = '', ...rest }: ButtonProps) {
  return (
    <button
      type="button"
      className={`inline-flex items-center justify-center gap-2 font-medium whitespace-nowrap transition disabled:opacity-50 disabled:cursor-not-allowed ${VARIANTS[variant]} ${SIZES[size]} ${className}`}
      {...rest}
    />
  );
}

import type React from 'react';

interface PageHeaderProps {
  title: string;
  subtitle?: React.ReactNode;
  /** Buttons on the right. */
  children?: React.ReactNode;
}

export function PageHeader({ title, subtitle, children }: PageHeaderProps) {
  return (
    <header className="mb-7 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="min-w-0">
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight break-words">{title}</h1>
        {subtitle && <div className="mt-1.5 text-sm text-zinc-300">{subtitle}</div>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}

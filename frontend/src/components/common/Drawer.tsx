import { useEffect } from 'react';
import type React from 'react';

interface DrawerProps {
  label: string;
  onClose: () => void;
  /** Tailwind max-width class. */
  width: string;
  children: React.ReactNode;
}

/** Side panel over the page. Render it outside elements with a transform or blur. */
export function Drawer({ label, onClose, width, children }: DrawerProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-black/60" onClick={onClose} />
      <aside
        role="dialog"
        aria-label={label}
        className={`drawer-in relative flex flex-col w-full h-full bg-[#12121b] border-l border-white/[0.08] shadow-2xl ${width}`}
      >
        {children}
      </aside>
    </div>
  );
}

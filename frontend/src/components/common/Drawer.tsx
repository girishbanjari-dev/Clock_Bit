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
      if (e.key !== 'Escape') return;
      e.preventDefault();
      onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex justify-end p-2.5 sm:p-4">
      <div className="fade-in absolute inset-0 bg-black/30" onClick={onClose} />
      <aside
        role="dialog"
        aria-label={label}
        className={`liquid liquid-dense drawer-in relative flex flex-col w-full rounded-[1.75rem] overflow-hidden ${width}`}
      >
        {children}
      </aside>
    </div>
  );
}

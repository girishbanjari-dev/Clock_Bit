import { useRef } from 'react';
import type React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { IconButton } from './IconButton';

interface ShelfProps {
  title: string;
  /** Makes the title a link to everything there is. */
  onOpen?: () => void;
  children: React.ReactNode;
}

/** A row of tiles that scrolls sideways. */
export function Shelf({ title, onOpen, children }: ShelfProps) {
  const listRef = useRef<HTMLUListElement>(null);
  const scroll = (direction: 1 | -1) => {
    const list = listRef.current;
    list?.scrollBy({ left: direction * list.clientWidth * 0.8, behavior: 'smooth' });
  };

  return (
    <section aria-label={title}>
      <div className="mb-3 flex items-center justify-between gap-4">
        <h2 className="min-w-0 text-xl font-bold tracking-tight">
          {onOpen ? (
            <button type="button" onClick={onOpen} className="flex max-w-full items-center gap-1 rounded-lg hover:text-indigo-100">
              <span className="truncate">{title}</span>
              <ChevronRight size={19} className="shrink-0 text-zinc-400" />
            </button>
          ) : (
            <span className="block truncate">{title}</span>
          )}
        </h2>
        <span className="hidden sm:flex">
          <IconButton label={`Scroll ${title} back`} onClick={() => scroll(-1)}>
            <ChevronLeft size={20} />
          </IconButton>
          <IconButton label={`Scroll ${title} on`} onClick={() => scroll(1)}>
            <ChevronRight size={20} />
          </IconButton>
        </span>
      </div>
      {/* Reaches the edges of the page, so tiles slide out of view instead of being cut off */}
      <ul
        ref={listRef}
        className="shelf flex gap-4 sm:gap-5 -mx-4 px-4 scroll-px-4 sm:-mx-8 sm:px-8 sm:scroll-px-8 pt-1 pb-4 overflow-x-auto"
      >
        {children}
      </ul>
    </section>
  );
}

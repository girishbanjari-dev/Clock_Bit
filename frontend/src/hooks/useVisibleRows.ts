import { useLayoutEffect, useRef, useState } from 'react';
import { OVERSCAN, visibleRange } from '../utils/visibleRange';

/** Shorter lists are drawn in full, which keeps the browser's own page search working. */
const DRAW_ALL_UP_TO = 150;

function scrollParent(element: HTMLElement): HTMLElement {
  for (let e = element.parentElement; e; e = e.parentElement) {
    if (/auto|scroll/.test(getComputedStyle(e).overflowY)) return e;
  }
  return document.documentElement;
}

/**
 * Draws only the rows of a long list that are on screen.
 *
 * Rows must share one height and carry `data-row`. Fill the space of the others with
 * an empty element of `before` and `after` pixels.
 */
export function useVisibleRows<T extends HTMLElement>(count: number) {
  const listRef = useRef<T>(null);
  const windowed = count > DRAW_ALL_UP_TO;
  const [range, setRange] = useState({ start: 0, end: 4 * OVERSCAN });
  const [rowHeight, setRowHeight] = useState(0);

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!windowed || !list) return;
    const view = scrollParent(list);
    let frame = 0;
    const update = () => {
      frame = 0;
      const height = list.querySelector<HTMLElement>('[data-row]')?.getBoundingClientRect().height ?? 0;
      const scrolled = view.getBoundingClientRect().top - list.getBoundingClientRect().top;
      const next = visibleRange(count, height, scrolled, view.clientHeight);
      setRowHeight(height);
      setRange((r) => (r.start === next.start && r.end === next.end ? r : next));
    };
    const schedule = () => {
      frame ||= requestAnimationFrame(update);
    };
    update();
    view.addEventListener('scroll', schedule, { passive: true });
    const observer = new ResizeObserver(schedule);
    observer.observe(view);
    return () => {
      cancelAnimationFrame(frame);
      view.removeEventListener('scroll', schedule);
      observer.disconnect();
    };
  }, [count, windowed]);

  if (!windowed) return { listRef, start: 0, end: count, before: 0, after: 0 };
  // The list may have become shorter since the range was worked out
  const end = Math.min(count, range.end);
  const start = Math.min(range.start, Math.max(0, end - 1));
  return { listRef, start, end, before: start * rowHeight, after: (count - end) * rowHeight };
}

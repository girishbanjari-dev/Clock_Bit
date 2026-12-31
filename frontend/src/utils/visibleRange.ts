export interface VisibleRange {
  /** First row to draw, and the one after the last. */
  start: number;
  end: number;
}

/** Rows drawn beyond each edge, so scrolling never shows a gap. */
export const OVERSCAN = 12;

/**
 * Which rows of a long list are on screen.
 *
 * @param scrolled How far the top of the list is above the top of the view, in pixels.
 */
export function visibleRange(count: number, rowHeight: number, scrolled: number, viewHeight: number): VisibleRange {
  if (rowHeight <= 0) return { start: 0, end: Math.min(count, 2 * OVERSCAN) };
  const last = Math.max(0, count - 1);
  const top = Math.min(last, Math.max(0, Math.floor(scrolled / rowHeight)));
  const bottom = Math.min(last, Math.max(0, Math.floor((scrolled + viewHeight) / rowHeight)));
  return { start: Math.max(0, top - OVERSCAN), end: Math.min(count, bottom + 1 + OVERSCAN) };
}

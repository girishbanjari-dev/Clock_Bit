import { useEffect, useId, useRef } from 'react';
import { displacementMap } from '../utils/refraction';

/** How far the rim bends the backdrop, in pixels. */
const STRENGTH = 46;

/** Only Chromium applies SVG filters to what is behind an element. */
const canRefract = typeof navigator !== 'undefined' && /Chrom(e|ium)\//.test(navigator.userAgent);

const SVG = 'http://www.w3.org/2000/svg';

function element(name: string, attributes: Record<string, string | number>): SVGElement {
  const node = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(value));
  return node;
}

/**
 * Makes an element with the `liquid` class bend the light at its rim.
 *
 * Other browsers keep the plain blur that the class gives.
 */
export function useLiquidGlass<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const id = `glass-${useId().replace(/[^\w-]/g, '')}`;

  useEffect(() => {
    const pane = ref.current;
    if (!pane || !canRefract) return;
    const svg = element('svg', { width: 0, height: 0, 'aria-hidden': 'true' });
    svg.setAttribute('style', 'position:absolute');
    document.body.append(svg);
    const canvas = document.createElement('canvas');

    const build = () => {
      const width = Math.round(pane.offsetWidth);
      const height = Math.round(pane.offsetHeight);
      if (width < 2 || height < 2) return;
      const radius = Math.min(parseFloat(getComputedStyle(pane).borderTopLeftRadius) || 0, height / 2, width / 2);
      canvas.width = width;
      canvas.height = height;
      canvas.getContext('2d')!.putImageData(new ImageData(displacementMap(width, height, radius), width, height), 0, 0);

      const filter = element('filter', {
        id,
        filterUnits: 'userSpaceOnUse',
        'color-interpolation-filters': 'sRGB',
        x: 0,
        y: 0,
        width,
        height,
      });
      filter.append(
        element('feGaussianBlur', { in: 'SourceGraphic', stdDeviation: 9, result: 'soft' }),
        element('feImage', { href: canvas.toDataURL(), x: 0, y: 0, width, height, result: 'map' }),
        element('feDisplacementMap', {
          in: 'soft',
          in2: 'map',
          scale: STRENGTH,
          xChannelSelector: 'R',
          yChannelSelector: 'G',
        })
      );
      svg.replaceChildren(filter);
      pane.style.backdropFilter = `url(#${id}) saturate(1.7) brightness(1.06)`;
    };

    build();
    const observer = new ResizeObserver(build);
    observer.observe(pane);
    return () => {
      observer.disconnect();
      svg.remove();
      pane.style.backdropFilter = '';
    };
  }, [id]);

  return ref;
}

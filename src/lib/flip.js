import { useLayoutEffect, useRef } from 'react';
import { prefersReducedMotion } from './scroll';

/**
 * Smooth re-ordering for a grid: when its items change (filters, sort), items
 * that stay glide from their old place to the new one, and new items rise in.
 * Items are matched by their data-ctx attribute.
 */
export function useFlip(deps) {
  const ref = useRef(null);
  const last = useRef(new Map());

  const measure = () => {
    const m = new Map();
    ref.current?.querySelectorAll(':scope > [data-ctx]').forEach((el) => m.set(el.dataset.ctx, { x: el.offsetLeft, y: el.offsetTop }));
    return m;
  };

  useLayoutEffect(() => {
    const grid = ref.current;
    if (!grid) return;
    const before = last.current;
    const now = measure();
    if (before.size && !prefersReducedMotion()) {
      grid.querySelectorAll(':scope > [data-ctx]').forEach((el, i) => {
        const was = before.get(el.dataset.ctx);
        const is = now.get(el.dataset.ctx);
        if (!el.animate) return;
        if (!was) {
          el.animate([{ opacity: 0, transform: 'translateY(22px)' }, { opacity: 1, transform: 'none' }], {
            duration: 520,
            delay: Math.min(i, 8) * 40,
            easing: 'cubic-bezier(.22,.7,.12,1)',
            fill: 'backwards',
          });
        } else if (was.x !== is.x || was.y !== is.y) {
          el.animate([{ transform: `translate(${was.x - is.x}px, ${was.y - is.y}px)` }, { transform: 'none' }], {
            duration: 560,
            easing: 'cubic-bezier(.22,.7,.12,1)',
          });
        }
      });
    }
    last.current = now;
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps

  // Keep positions current when the window is resized, so the next change starts from the right place.
  useLayoutEffect(() => {
    const onResize = () => (last.current = measure());
    addEventListener('resize', onResize);
    return () => removeEventListener('resize', onResize);
  }, []);

  return ref;
}

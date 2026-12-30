import { useEffect, useRef, useState } from 'react';
import { prefersReducedMotion } from './scroll';

const easeOut = (t) => 1 - Math.pow(1 - t, 3);

/**
 * A number that glides to its new value (e.g. a look total). Jumps straight
 * there when the visitor prefers reduced motion. Returns [value, changedKey]:
 * changedKey bumps on every change so a class can replay a pulse.
 */
export function useCountUp(target, duration = 520) {
  const [value, setValue] = useState(target);
  const [changedKey, setChangedKey] = useState(0);
  const from = useRef(target);
  const frame = useRef(0);

  useEffect(() => {
    if (from.current === target) return;
    cancelAnimationFrame(frame.current);
    setChangedKey((k) => k + 1);
    if (prefersReducedMotion()) {
      from.current = target;
      setValue(target);
      return;
    }
    const start = performance.now();
    const begin = from.current;
    const step = (now) => {
      const t = Math.min(1, (now - start) / duration);
      const v = Math.round(begin + (target - begin) * easeOut(t));
      from.current = v;
      setValue(v);
      if (t < 1) frame.current = requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame.current);
  }, [target, duration]);

  return [value, changedKey];
}

const inView = (r) => r.width > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;

/**
 * Fly a copy of an image from one place to another (an ornament into "Your look").
 * The destination is hidden until the copy lands. Skipped with reduced motion,
 * or when either end is off screen.
 */
export function flyImage(src, fromRect, toEl) {
  if (prefersReducedMotion() || !fromRect || !toEl || !toEl.animate) return;
  const to = toEl.getBoundingClientRect();
  if (!inView(fromRect) || !inView(to)) return;

  const ghost = document.createElement('img');
  ghost.src = src;
  ghost.alt = '';
  ghost.className = 'sd-fly';
  Object.assign(ghost.style, { left: `${fromRect.left}px`, top: `${fromRect.top}px`, width: `${fromRect.width}px`, height: `${fromRect.height}px` });
  document.body.appendChild(ghost);
  toEl.classList.add('sd-landing');

  const dx = to.left + to.width / 2 - (fromRect.left + fromRect.width / 2);
  const dy = to.top + to.height / 2 - (fromRect.top + fromRect.height / 2);
  const sx = to.width / fromRect.width;
  const sy = to.height / fromRect.height;
  // A slight lift on the way, like a piece being picked up and set down.
  const anim = ghost.animate(
    [
      { transform: 'translate(0,0) scale(1)', opacity: 1 },
      { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 40}px) scale(${(1 + sx) / 2}, ${(1 + sy) / 2})`, opacity: 1, offset: 0.55 },
      { transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`, opacity: 0.9 },
    ],
    { duration: 680, easing: 'cubic-bezier(.22,.7,.12,1)' }
  );
  const done = () => {
    ghost.remove();
    toEl.classList.remove('sd-landing');
  };
  anim.onfinish = done;
  anim.oncancel = done;
}

/**
 * Adds `is-in` to the element the first time it scrolls into view, for entrance
 * animations. Without IntersectionObserver it is shown at once.
 */
export function useInView(rootMargin = '0px 0px -12% 0px') {
  const ref = useRef(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || inView) return;
    if (!('IntersectionObserver' in window)) {
      setInView(true);
      return;
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setInView(true);
          io.disconnect();
        }
      },
      { rootMargin }
    );
    io.observe(el);
    // The entrance is a nicety. Never leave the section blank for a slow phone, a printout or a reader that does not scroll.
    const t = setTimeout(() => setInView(true), 4000);
    return () => {
      clearTimeout(t);
      io.disconnect();
    };
  }, [inView, rootMargin]);
  return [ref, inView];
}

/**
 * Animate a fixed-position copy of an image between two boxes, keeping its
 * crop (object-fit: cover). Resolves when it lands.
 */
export function glideBox(src, from, to, { duration = 720, objectPosition = '50% 18%' } = {}) {
  return new Promise((resolve) => {
    const ghost = document.createElement('img');
    ghost.src = src;
    ghost.alt = '';
    ghost.className = 'sd-fly sd-carry';
    ghost.style.objectPosition = objectPosition;
    document.body.appendChild(ghost);
    const box = (r) => ({ left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
    Object.assign(ghost.style, box(from));
    const anim = ghost.animate([box(from), box(to)], { duration, easing: 'cubic-bezier(.22,.7,.12,1)', fill: 'forwards' });
    const done = () => {
      ghost.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, fill: 'forwards' }).onfinish = () => ghost.remove();
      resolve();
    };
    anim.onfinish = done;
    anim.oncancel = done;
  });
}

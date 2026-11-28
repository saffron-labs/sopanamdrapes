import { useEffect, useRef } from 'react';
import { prefersReducedMotion } from './scroll';

const REEL_SECONDS = 80; // matches .reel-track's saree-reel animation in site.css

/**
 * Lets the home saree reel be grabbed and flung like silk: it follows the
 * pointer, glides to a stop, then the slow loop carries on from there.
 * Taps still open the saree; only real drags are swallowed.
 */
export function useReelDrag(enabled) {
  const ref = useRef(null);

  useEffect(() => {
    const reel = ref.current;
    const track = reel?.querySelector('.reel-track');
    if (!enabled || !reel || !track || prefersReducedMotion()) return;

    let x = 0;
    let startX = 0;
    let startOffset = 0;
    let lastX = 0;
    let lastT = 0;
    let velocity = 0;
    let dragging = false;
    let moved = false;
    let glide = 0;

    const half = () => track.scrollWidth / 2;
    const wrap = (v) => {
      const h = half();
      return ((v % h) - h) % h; // keep within (-h, 0]
    };
    const currentX = () => new DOMMatrix(getComputedStyle(track).transform).m41;
    const hold = (v) => {
      x = wrap(v);
      track.style.animation = 'none';
      track.style.transform = `translateX(${x}px)`;
    };
    const resume = () => {
      const progress = -x / half();
      track.style.transform = '';
      track.style.animation = '';
      track.style.animationDelay = `${-progress * REEL_SECONDS}s`;
    };

    const down = (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      cancelAnimationFrame(glide);
      dragging = true;
      moved = false;
      startX = lastX = e.clientX;
      lastT = performance.now();
      startOffset = currentX();
      hold(startOffset);
      reel.classList.add('is-dragging');
    };
    const move = (e) => {
      if (!dragging) return;
      const dx = e.clientX - startX;
      if (Math.abs(dx) > 6 && !moved) {
        moved = true;
        reel.setPointerCapture?.(e.pointerId);
      }
      const now = performance.now();
      velocity = (e.clientX - lastX) / Math.max(1, now - lastT);
      lastX = e.clientX;
      lastT = now;
      if (moved) hold(startOffset + dx);
    };
    const up = () => {
      if (!dragging) return;
      dragging = false;
      reel.classList.remove('is-dragging');
      if (!moved) {
        resume();
        return;
      }
      // Only the click that ends this drag is swallowed, never a later one.
      setTimeout(() => (moved = false), 60);
      // Glide to a stop, like fabric settling.
      let v = velocity * 16;
      const step = () => {
        v *= 0.94;
        hold(x + v);
        if (Math.abs(v) > 0.3) glide = requestAnimationFrame(step);
        else resume();
      };
      glide = requestAnimationFrame(step);
    };
    // A drag shouldn't also count as a click on a saree.
    const click = (e) => {
      if (moved) {
        e.preventDefault();
        e.stopPropagation();
        moved = false;
      }
    };

    reel.addEventListener('pointerdown', down);
    addEventListener('pointermove', move);
    addEventListener('pointerup', up);
    addEventListener('pointercancel', up);
    reel.addEventListener('click', click, true);
    return () => {
      cancelAnimationFrame(glide);
      reel.removeEventListener('pointerdown', down);
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', up);
      removeEventListener('pointercancel', up);
      reel.removeEventListener('click', click, true);
      track.style.cssText = '';
    };
  }, [enabled]);

  return ref;
}

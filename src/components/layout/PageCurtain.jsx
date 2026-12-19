import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { carryJustStarted } from '../../lib/carry';
import { LogoMark } from '../brand/Logo';

const ENTERED_KEY = 'sd-entered';

/** True only the first time this tab opens the site, so the brand curtain plays once per visit. */
function firstEntry() {
  try {
    if (sessionStorage.getItem(ENTERED_KEY)) return false;
    sessionStorage.setItem(ENTERED_KEY, '1');
    return true;
  } catch {
    return false;
  }
}

// Read once when the app loads (not inside render, where StrictMode would run it twice).
const ENTRY_PLAY = firstEntry() ? { n: 1, kind: 'brand' } : null;

/**
 * Page transitions, in two weights:
 * - brand: the maroon panel with the gold S lifts off the page. Only when a
 *   visitor first comes into the site (once per tab).
 * - veil: every later page change gets a light frosted veil in the page's own
 *   colour, with a faint gold S, that clears in under half a second.
 * Nothing for #jumps or ?query changes on the same page. Hidden entirely by
 * CSS for reduced motion.
 */
export function PageCurtain() {
  const { pathname } = useLocation();
  const first = useRef(pathname);
  const [play, setPlay] = useState(ENTRY_PLAY);

  useEffect(() => {
    if (pathname === first.current) return;
    first.current = pathname;
    if (carryJustStarted()) return; // the carried photo is the transition
    setPlay((p) => ({ n: (p?.n || 0) + 1, kind: 'veil' }));
  }, [pathname]);

  useEffect(() => {
    if (!play) return;
    const t = setTimeout(() => setPlay(null), play.kind === 'brand' ? 1000 : 600);
    return () => clearTimeout(t);
  }, [play]);

  if (!play) return null;
  if (play.kind === 'veil') {
    return (
      <div key={play.n} className="sd-veil" aria-hidden="true">
        <LogoMark className="sd-veil-mark" />
      </div>
    );
  }
  return (
    <div key={play.n} className="sd-curtain" aria-hidden="true">
      <LogoMark className="sd-curtain-mark" />
    </div>
  );
}

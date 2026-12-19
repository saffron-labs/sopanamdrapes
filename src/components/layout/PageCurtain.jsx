import { useEffect, useRef, useState } from 'react';
import { useHref, useLocation, useNavigate } from 'react-router-dom';
import { carryJustStarted } from '../../lib/carry';
import { prefersReducedMotion } from '../../lib/scroll';
import { LogoMark } from '../brand/Logo';

const ENTERED_KEY = 'sd-entered';
const COVER_MS = 280; // the veil fades in over the old page before we move
const REVEAL_MS = 900; // then holds the S and dissolves into the new page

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

/** The in-app path a plain left click on this link would open, or null to leave the click alone. */
function linkTarget(e, base) {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return null;
  const a = e.target.closest?.('a[href]');
  if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download')) return null;
  const url = new URL(a.href, location.href);
  if (url.origin !== location.origin) return null;
  if (url.pathname === location.pathname) return null; // #jumps and ?query changes
  if (/styling-room\.html$/.test(url.pathname)) return null; // the carried photo is that transition
  if (base && !url.pathname.startsWith(base)) return null;
  return url.pathname.slice(base.length) + url.search + url.hash;
}

/**
 * Page transitions, in two weights:
 * - brand: the maroon panel with the gold S lifts off the page. Only when a
 *   visitor first comes into the site (once per tab).
 * - veil: every later page change. A light cover in the page's own colour
 *   fades in over the old page with the gold S, then the route changes behind
 *   it, and it dissolves into the new page (about 1.2s in all).
 * Nothing for #jumps or ?query changes on the same page, and nothing at all
 * for reduced motion.
 */
export function PageCurtain() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const base = useHref('/').replace(/\/$/, '');
  const first = useRef(pathname);
  const covering = useRef(false);
  const [play, setPlay] = useState(ENTRY_PLAY);

  // Plain link clicks: cover the old page first, then move.
  useEffect(() => {
    const onClick = (e) => {
      if (covering.current || prefersReducedMotion()) return;
      const to = linkTarget(e, base);
      if (to == null) return;
      e.preventDefault();
      covering.current = true;
      setPlay((p) => ({ n: (p?.n || 0) + 1, kind: 'cover' }));
      setTimeout(() => navigate(to), COVER_MS);
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [base, navigate]);

  useEffect(() => {
    if (pathname === first.current) return;
    first.current = pathname;
    const wasCovered = covering.current;
    covering.current = false;
    if (!wasCovered && carryJustStarted()) return; // the carried photo is the transition
    setPlay((p) => ({ n: (p?.n || 0) + 1, kind: wasCovered ? 'reveal' : 'veil' }));
  }, [pathname]);

  useEffect(() => {
    if (!play) return;
    const ms = { brand: 1000, cover: COVER_MS + 1500, reveal: REVEAL_MS + 100, veil: REVEAL_MS + 100 }[play.kind];
    const t = setTimeout(() => {
      covering.current = false; // a cover that never led anywhere must not stay up
      setPlay(null);
    }, ms);
    return () => clearTimeout(t);
  }, [play]);

  if (!play) return null;
  if (play.kind === 'brand') {
    return (
      <div key={play.n} className="sd-curtain" aria-hidden="true">
        <LogoMark className="sd-curtain-mark" />
      </div>
    );
  }
  // cover -> reveal keeps the same element (no key change), so the S never blinks.
  return (
    <div key={play.kind === 'veil' ? play.n : 'veil'} className={`sd-veil is-${play.kind}`} aria-hidden="true">
      <LogoMark className="sd-veil-mark" />
    </div>
  );
}

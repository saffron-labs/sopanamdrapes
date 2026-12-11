import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { carryJustStarted } from '../../lib/carry';
import { LogoMark } from '../brand/Logo';

/**
 * Moving to another page: a maroon panel with the gold S lifts off the new page.
 * Not on first load, not for #jumps or ?query changes on the same page. Hidden
 * entirely by CSS for reduced motion.
 */
export function PageCurtain() {
  const { pathname } = useLocation();
  const first = useRef(pathname);
  const [play, setPlay] = useState(0);

  useEffect(() => {
    if (pathname === first.current) return;
    first.current = pathname;
    if (carryJustStarted()) return; // the carried photo is the transition
    setPlay((n) => n + 1);
  }, [pathname]);

  useEffect(() => {
    if (!play) return;
    const t = setTimeout(() => setPlay(0), 1000);
    return () => clearTimeout(t);
  }, [play]);

  if (!play) return null;
  return (
    <div key={play} className="sd-curtain" aria-hidden="true">
      <LogoMark className="sd-curtain-mark" />
    </div>
  );
}

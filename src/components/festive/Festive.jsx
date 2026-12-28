import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useShop } from '../../context/ShopContext';
import { currentFestival } from '../../lib/festive';
import { Headline } from '../../lib/richText';
import { readString, writeString } from '../../lib/storage';

// The festive layer the owner sets on Site content → Festivals & offers: festive colours on <html>, a garland or
// lights under the menu, a few falling petals, and the festival pop-up. Nothing here runs outside a festival.

const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Festive colours for the whole site (festive.css reads html[data-festive]). */
function useFestiveTheme() {
  const f = currentFestival();
  const theme = f && f.look.theme !== 'none' ? f.look.theme : '';
  const festive = !!f;
  useEffect(() => {
    const root = document.documentElement;
    if (theme) root.dataset.festive = theme;
    else delete root.dataset.festive;
    document.body.classList.toggle('is-festive', festive);
  }, [theme, festive]);
}

/** Hangs under the header, like a thoranam over a doorway. Purely decorative. */
export function FestiveDecor() {
  const f = currentFestival();
  if (!f || f.look.decor === 'none') return null;
  return (
    <div className={`sd-decor sd-decor-${f.look.decor}`} aria-hidden="true">
      {f.look.decor === 'garland' ? <i /> : null}
    </div>
  );
}

const PETALS = Array.from({ length: 18 }, (_, i) => ({
  left: `${(i * 97) % 100}%`,
  size: 9 + ((i * 7) % 9),
  delay: `${((i * 0.53) % 4).toFixed(2)}s`,
  dur: `${(5.5 + ((i * 1.3) % 3.5)).toFixed(2)}s`,
  drift: `${(i % 2 ? 1 : -1) * (20 + ((i * 13) % 60))}px`,
  tone: i % 3,
}));
/** A few petals drift down once per visit, then go. Never for shoppers who ask for less motion. */
export function FestivePetals() {
  const f = currentFestival();
  const want = !!f?.look.petals;
  const id = f?.id;
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (!want || reducedMotion()) return undefined;
    const key = `sd-petals-${id}`;
    if (readString(key, 'session')) return undefined;
    const on = setTimeout(() => {
      writeString(key, '1', 'session');
      setShow(true);
    }, 400);
    const off = setTimeout(() => setShow(false), 11400);
    return () => {
      clearTimeout(on);
      clearTimeout(off);
    };
  }, [want, id]);
  if (!show) return null;
  return (
    <div className="sd-petals" aria-hidden="true">
      {PETALS.map((p, i) => (
        <i
          key={i}
          className={`t${p.tone}`}
          style={{ left: p.left, width: p.size, height: p.size * 0.8, animationDelay: p.delay, animationDuration: p.dur, '--drift': p.drift }}
        />
      ))}
    </div>
  );
}

/** Has this shopper already seen this festival's pop-up often enough? */
function seenRecently(id, repeat) {
  if (repeat === 'session') return !!readString(`sd-fpop-${id}`, 'session');
  const at = Number(readString(`sd-fpop-${id}`)) || 0;
  if (!at) return false;
  return repeat === 'once' ? true : Date.now() - at < 20 * 3600_000;
}
function markSeen(id, repeat) {
  if (repeat === 'session') writeString(`sd-fpop-${id}`, '1', 'session');
  else writeString(`sd-fpop-${id}`, String(Date.now()));
}

const isHome = (path) => path === '/' || path === '/index.html';

/** The festival pop-up: photo, headline, an optional promo code with Copy, and one button. */
export function FestivePopup() {
  const f = currentFestival();
  const p = f?.popup;
  const { pathname } = useLocation();
  const { overlay, toast } = useShop();
  const [open, setOpen] = useState(false);
  const closeRef = useRef(null);
  const lastFocus = useRef(null);
  const allowedHere = !!p?.on && (p.where === 'all' || isHome(pathname)) && pathname !== '/styling-room.html';

  // Wait the owner's delay, and never on top of the bag, checkout or another window.
  const fid = f?.id;
  const repeat = p?.repeat;
  const delay = p?.delay ?? 4;
  useEffect(() => {
    if (!fid || !allowedHere || open || overlay || seenRecently(fid, repeat)) return undefined;
    const t = setTimeout(() => {
      lastFocus.current = document.activeElement;
      markSeen(fid, repeat);
      setOpen(true);
    }, Math.max(0, delay) * 1000);
    return () => clearTimeout(t);
  }, [fid, repeat, delay, allowedHere, open, overlay]);

  useEffect(() => {
    if (!open) return undefined;
    closeRef.current?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  useEffect(() => {
    if (!open && lastFocus.current) {
      lastFocus.current.focus?.();
      lastFocus.current = null;
    }
  }, [open]);

  if (!open || !p) return null;
  const close = () => setOpen(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(p.code);
      toast(`Code ${p.code} copied. Use it at checkout.`);
    } catch {
      toast(`Your code is ${p.code}`);
    }
  };
  const img = p.image || '';
  return (
    <div className="sd-fpop" role="presentation" onClick={(e) => e.target === e.currentTarget && close()}>
      <div className={`sd-fpop-card${img ? ' has-img' : ''}`} role="dialog" aria-modal="true" aria-labelledby="sd-fpop-h">
        <button ref={closeRef} className="sd-fpop-x" type="button" aria-label="Close" onClick={close}>
          ×
        </button>
        {img ? <img className="sd-fpop-img" src={img} alt="" /> : null}
        <div className="sd-fpop-body">
          {p.eyebrow ? <p className="sd-fpop-eyebrow">{p.eyebrow}</p> : null}
          <h2 id="sd-fpop-h">
            <Headline text={p.headline || f.name} />
          </h2>
          {p.text ? <p className="sd-fpop-text">{p.text}</p> : null}
          {p.code ? (
            <button className="sd-fpop-code" type="button" onClick={copy} aria-label={`Copy the code ${p.code}`}>
              <span>{p.code}</span>
              <em>Copy</em>
            </button>
          ) : null}
          <Link className="btn sd-fpop-go" to={p.link || '/festive.html'} onClick={close}>
            {p.button || 'Shop the offer'}
          </Link>
          <button className="sd-fpop-later" type="button" onClick={close}>
            Maybe later
          </button>
        </div>
      </div>
    </div>
  );
}

/** Everything festive that sits outside the page itself. */
export function FestiveLayer() {
  useFestiveTheme();
  return (
    <>
      <FestivePetals />
      <FestivePopup />
    </>
  );
}

import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useShop } from '../../context/ShopContext';
import { currentFestival } from '../../lib/festive';
import { Headline } from '../../lib/richText';
import { readString, writeString } from '../../lib/storage';

// The festive layer the owner sets on Site content → Festivals & offers: the festival's colour (announcement bar,
// offer tags, pop-up), a real marigold thoranam under the menu, and the festival pop-up. Nothing runs outside a festival.

/** Built-in pop-up photo, used when the owner has not uploaded one. */
const FESTIVE_STILL_LIFE = 'img/festive-still-life.jpg';
const GARLAND = 'img/festive-garland.webp';

function useFestiveTheme() {
  const f = currentFestival();
  const theme = f && f.look.theme !== 'none' ? f.look.theme : '';
  const festive = !!f;
  const bar = f && f.look.bar && f.look.bar !== 'festival' ? f.look.bar : '';
  useEffect(() => {
    const root = document.documentElement;
    if (theme) root.dataset.festive = theme;
    else delete root.dataset.festive;
    if (bar) root.dataset.festBar = bar;
    else delete root.dataset.festBar;
    document.body.classList.toggle('is-festive', festive);
  }, [theme, bar, festive]);
}

/** A marigold and mango-leaf thoranam hanging under the header, like over a doorway. Decorative only. */
export function FestiveDecor() {
  const f = currentFestival();
  if (!f || f.look.decor !== 'garland') return null;
  return <div className="sd-decor sd-decor-garland" style={{ backgroundImage: `url(${GARLAND})` }} aria-hidden="true" />;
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
const niceDate = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', timeZone: 'UTC' });

/** The festival pop-up: a photo beside the words, an optional promo code, one button. */
export function FestivePopup() {
  const f = currentFestival();
  const p = f?.popup;
  const { pathname } = useLocation();
  const { overlay, toast } = useShop();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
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
      setCopied(true);
    } catch {
      toast(`Your code is ${p.code}`);
    }
  };
  const sale = f.sale.percent > 0 ? `${f.sale.percent}% off until ${niceDate(f.end)}` : '';
  return (
    <div className="sd-fpop" role="presentation" onClick={(e) => e.target === e.currentTarget && close()}>
      <div className="sd-fpop-card" role="dialog" aria-modal="true" aria-labelledby="sd-fpop-h">
        <button ref={closeRef} className="sd-fpop-x" type="button" aria-label="Close" onClick={close}>
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        </button>
        <img className="sd-fpop-img" src={p.image || FESTIVE_STILL_LIFE} alt="" />
        <div className="sd-fpop-body">
          {p.eyebrow ? <p className="sd-fpop-eyebrow">{p.eyebrow}</p> : null}
          <h2 id="sd-fpop-h">
            <Headline text={p.headline || f.name} />
          </h2>
          {p.text ? <p className="sd-fpop-text">{p.text}</p> : null}
          {sale ? <p className="sd-fpop-sale">{sale}</p> : null}
          {p.code ? (
            <p className="sd-fpop-code">
              <span>
                Use code <b>{p.code}</b> at checkout
              </span>
              <button type="button" onClick={copy}>
                {copied ? 'Copied' : 'Copy'}
              </button>
            </p>
          ) : null}
          <div className="sd-fpop-actions">
            <Link className="btn sd-fpop-go" to={p.link || '/festive.html'} onClick={close}>
              {p.button || 'Shop the offer'}
            </Link>
            <button className="sd-fpop-later" type="button" onClick={close}>
              Not now
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Everything festive that sits outside the page itself. */
export function FestiveLayer() {
  useFestiveTheme();
  return <FestivePopup />;
}

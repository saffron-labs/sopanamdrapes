import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useShop } from '../context/ShopContext';
import { inr } from '../lib/format';
import { LogoLockup } from '../components/brand/Logo';
import { SareeImg } from '../components/cards/SareeImg';

const s = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round' };
export const Ic = {
  back: <svg viewBox="0 0 24 24" {...s}><path d="M15 5l-7 7 7 7" /></svg>,
  bag: <svg viewBox="0 0 24 24" {...s}><path d="M5 8h14l-1 12H6z" /><path d="M9 8V6a3 3 0 016 0v2" /></svg>,
  search: <svg viewBox="0 0 24 24" {...s}><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4 4" /></svg>,
  filter: <svg viewBox="0 0 24 24" {...s}><path d="M4 7h10M18 7h2M4 17h2M10 17h10" /><circle cx="16" cy="7" r="2" /><circle cx="8" cy="17" r="2" /></svg>,
  menu: <svg viewBox="0 0 24 24" {...s}><path d="M4 7h16M4 12h10M4 17h16" /></svg>,
  share: <svg viewBox="0 0 24 24" {...s}><circle cx="6" cy="12" r="2.5" /><circle cx="18" cy="6" r="2.5" /><circle cx="18" cy="18" r="2.5" /><path d="M8 11l8-4M8 13l8 4" /></svg>,
  heart: <svg viewBox="0 0 24 24" {...s}><path d="M12 20.5s-7.5-4.6-9.3-9.2C1.5 8 3.4 5 6.6 5c1.9 0 3.4 1 4.2 2.4h.4C12 6 13.5 5 15.4 5c3.2 0 5.1 3 3.9 6.3C19.5 15.9 12 20.5 12 20.5z" /></svg>,
};

/** Marks the page as a phone screen so the desktop header hides. */
export function usePhoneScreen() {
  useEffect(() => {
    document.body.classList.add('ph-screen');
    return () => document.body.classList.remove('ph-screen');
  }, []);
}

/** Tags shown on the tile, as in the design. */
const TAGS = { SA00003: 'New in', SA00004: 'New in', SA00007: 'New in', SA00002: 'Best Seller', SA00006: 'Best Seller', SA00001: 'Bridal' };

export function BagButton({ square }) {
  const { bag, setOverlay } = useShop();
  return (
    <button type="button" className={`ph-ib${square ? ' sq' : ''}`} aria-label="Open bag" onClick={() => setOverlay('bag')}>
      {Ic.bag}
      {bag.length > 0 && <i>{bag.length}</i>}
    </button>
  );
}

export function SearchRow() {
  const { setOverlay } = useShop();
  return (
    <div className="ph-search">
      <button type="button" className="ph-sf" onClick={() => setOverlay('search')}>
        {Ic.search}
        <span>Search sarees, accessories, looks…</span>
      </button>
      <button type="button" className="ph-fb" aria-label="Search and filter" onClick={() => setOverlay('search')}>
        {Ic.filter}
      </button>
    </div>
  );
}

export function Heart({ id, name }) {
  const { wish, toggleWish } = useShop();
  const on = wish.has(id);
  return (
    <button
      type="button"
      className={`ph-hb${on ? ' on' : ''}`}
      aria-pressed={on}
      aria-label={`${on ? 'Remove' : 'Save'} ${name} ${on ? 'from' : 'to'} favourites`}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        toggleWish(id);
      }}
    >
      {Ic.heart}
    </button>
  );
}

/** Soft grey tile with photo, heart and tag; name and price below. */
export function PhoneCard({ s }) {
  const tag = TAGS[s.id];
  return (
    <Link className="ph-card" to={`/saree.html?id=${s.id}`}>
      <div className="ph-tile">
        <SareeImg id={s.id} alt={`${s.name}, ${s.tone}`} />
        <Heart id={s.id} name={s.name} />
        {tag && <span className="ph-tag">{tag}</span>}
      </div>
      <div className="ph-name">{s.name}</div>
      <div className="ph-sub">{s.tone}, {s.fabric}</div>
      <div className="ph-foot2">
        <div className="ph-price">
          <b>{inr(s.eff)}</b>
          {s.disc > 0 && <s>{inr(s.mrp)}</s>}
        </div>
        <span className="ph-go" aria-hidden="true">↗</span>
      </div>
    </Link>
  );
}

const FOOT = [
  ['Shop', [['/bridal.html', 'The Bridal House'], ['/festive.html', 'Festive Kerala'], ['/celebrations.html', 'Celebrations'], ['/occasions.html', 'Occasions & Parties'], ['/everyday.html', 'Everyday & Office'], ['/accessories.html', 'Fine Accessories']]],
  ['Explore', [['/styling-room.html', 'Styling Room'], ['/#heritage', 'Our Heritage']]],
];

/** Short footer for phones: collapsed link groups, one contact row, copyright. */
export function PhoneFooter() {
  return (
    <footer className="ph-foot">
      <div className="ph-foot-brand">
        <LogoLockup className="ph-foot-logo" title="Sopanam Drapes" />
        <p>South Indian sarees &amp; matching accessories, ready to wear.</p>
      </div>
      {FOOT.map(([title, links]) => (
        <details key={title}>
          <summary>{title}</summary>
          <ul>
            {links.map(([to, label]) => (
              <li key={to}>
                <Link to={to}>{label}</Link>
              </li>
            ))}
          </ul>
        </details>
      ))}
      <details>
        <summary>Help &amp; contact</summary>
        <ul>
          <li><a href="https://wa.me/919847012345" target="_blank" rel="noopener noreferrer">WhatsApp stylist · +91 98470 12345</a></li>
          <li><a href="mailto:care@sopanamdrapes.com">care@sopanamdrapes.com</a></li>
          <li><span>Fort Kochi Store · Mon – Sat, 10 AM – 7 PM</span></li>
          <li><span>Silk Mark certified · Insured delivery · 7-day returns</span></li>
        </ul>
      </details>
      <p className="ph-foot-c">&copy; 2026 Sopanam Drapes Private Limited</p>
    </footer>
  );
}

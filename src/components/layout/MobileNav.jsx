import { createPortal } from 'react-dom';
import { NavLink, useLocation } from 'react-router-dom';
import { useShop } from '../../context/ShopContext';
import { pageName } from '../../lib/pageName';

const stroke = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round' };

const Home = () => (
  <svg viewBox="0 0 24 24" {...stroke} aria-hidden="true"><path d="M4 11l8-7 8 7v9a1 1 0 01-1 1h-4v-6H9v6H5a1 1 0 01-1-1z" /></svg>
);
const Shop = () => (
  <svg viewBox="0 0 24 24" {...stroke} aria-hidden="true"><rect x="4" y="4" width="7" height="7" rx="2" /><rect x="13" y="4" width="7" height="7" rx="2" /><rect x="4" y="13" width="7" height="7" rx="2" /><rect x="13" y="13" width="7" height="7" rx="2" /></svg>
);
const Spark = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" /><path d="M19 16l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z" /></svg>
);
const Heart = () => (
  <svg viewBox="0 0 24 24" {...stroke} aria-hidden="true"><path d="M12 20.5s-7.5-4.6-9.3-9.2C1.5 8 3.4 5 6.6 5c1.9 0 3.4 1 4.2 2.4h.4C12 6 13.5 5 15.4 5c3.2 0 5.1 3 3.9 6.3C19.5 15.9 12 20.5 12 20.5z" /></svg>
);
const Me = () => (
  <svg viewBox="0 0 24 24" {...stroke} aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4.2 3.6-7 8-7s8 2.8 8 7" /></svg>
);

/** Phone-only search pill: opens the existing search overlay. Hidden on desktop by CSS. */
export function MobileSearch() {
  const { setOverlay } = useShop();
  const page = pageName(useLocation().pathname);
  if (page) return null; // every phone screen now has its own search row
  return (
    <div className="m-search">
      <button type="button" className="m-search-field" onClick={() => setOverlay('search')}>
        <svg viewBox="0 0 24 24" {...stroke} aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4 4" /></svg>
        <span>Search sarees, accessories, looks…</span>
      </button>
      <button type="button" className="m-search-filter" aria-label="Browse all sarees" onClick={() => setOverlay('search')}>
        <svg viewBox="0 0 24 24" {...stroke} aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h2M10 17h10" /><circle cx="16" cy="7" r="2" /><circle cx="8" cy="17" r="2" /></svg>
      </button>
    </div>
  );
}

/** Floating pill tab bar for phones. Sakhi gets the raised centre slot. */
export function MobileNav() {
  const { setOverlay, wish } = useShop();
  const { pathname } = useLocation();
  const page = pageName(pathname);
  // Product page has its own buy bar; the Styling Room is its own app-like screen.
  if (page === 'saree' || page === 'accessory' || page === 'styling-room') return null;

  const openAccount = (view) => {
    setOverlay('account');
    if (view) setTimeout(() => window.dispatchEvent(new CustomEvent('sd-account-view', { detail: view })), 80);
  };
  const shopActive = ['bridal', 'festive', 'celebrations', 'parties', 'everyday', 'ornaments'].includes(page);

  return createPortal(
    <div className="m-nav" role="navigation" aria-label="App">
      <NavLink to="/" end className={() => `m-ni${page === 'index' ? ' act' : ''}`}>
        <Home /><span>Home</span>
      </NavLink>
      <NavLink to="/festive.html" className={() => `m-ni${shopActive ? ' act' : ''}`}>
        <Shop /><span>Shop</span>
      </NavLink>
      <button type="button" className="m-ni mid" aria-label="Ask Sakhi, your stylist" onClick={() => window.dispatchEvent(new Event('sd-ask-sakhi'))}>
        <Spark />
      </button>
      <button type="button" className="m-ni" onClick={() => openAccount('favourites')}>
        <Heart /><span>Saved</span>
        {wish.size > 0 && <i className="m-dot">{wish.size}</i>}
      </button>
      <button type="button" className="m-ni" onClick={() => openAccount()}>
        <Me /><span>Account</span>
      </button>
    </div>,
    document.body
  );
}

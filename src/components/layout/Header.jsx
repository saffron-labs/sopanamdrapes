import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { NAV } from '../../data/pages';
import { useShop } from '../../context/ShopContext';
import { writeString } from '../../lib/storage';
import { AccountIcon, BagIcon, MenuIcon, SearchIcon, ThemeIcon } from '../icons';

function toggleTheme() {
  const root = document.documentElement;
  const isDark = root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme:dark)').matches;
  root.dataset.theme = isDark ? 'light' : 'dark';
  writeString('sd-theme', root.dataset.theme);
}

export function Header() {
  const { bag, setOverlay } = useShop();
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { pathname } = useLocation();

  useEffect(() => setMenuOpen(false), [pathname]);

  useEffect(() => {
    const sync = () => setScrolled(window.scrollY > 28);
    sync();
    window.addEventListener('scroll', sync, { passive: true });
    return () => window.removeEventListener('scroll', sync);
  }, []);

  const className = [menuOpen && 'open', scrolled && 'is-scrolled'].filter(Boolean).join(' ') || undefined;

  return (
    <header className={className}>
      <div className="bar">
        <button
          className="ibtn menu"
          type="button"
          aria-label={menuOpen ? 'Close menu' : 'Open menu'}
          aria-expanded={menuOpen}
          aria-controls="mainNav"
          onClick={() => setMenuOpen((open) => !open)}
        >
          <MenuIcon />
        </button>
        <Link className="brand" to="/" aria-label="Sopanam Drapes home">
          Sopanam Drapes<span>Sarees &amp; ornaments</span>
        </Link>
        <nav id="mainNav" aria-label="Main">
          {NAV.map(([to, label]) => (
            <NavLink key={to} to={to} className={() => undefined}>
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="tools">
          <button className="ibtn hide-m" type="button" aria-label="Search" onClick={() => setOverlay('search')}>
            <SearchIcon />
          </button>
          <button className="ibtn hide-m" type="button" aria-label="Account" onClick={() => setOverlay('account')}>
            <AccountIcon />
          </button>
          <button className="ibtn" type="button" aria-label="Switch light or dark" onClick={toggleTheme}>
            <ThemeIcon />
          </button>
          <button className="ibtn" type="button" aria-label="Open bag" onClick={() => setOverlay('bag')}>
            <BagIcon />
            <span className="badge" aria-live="polite" hidden={!bag.length}>
              {bag.length}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}

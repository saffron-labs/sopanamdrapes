import { useState } from 'react';
import { Link } from 'react-router-dom';
import { FEATURED_ORDER, saree } from '../data/catalog';
import { LogoLockup, LogoMark } from '../components/brand/Logo';
import { NAV } from '../data/pages';
import { phoneHero } from '../data/site';
import { Headline } from '../lib/richText';
import { PhoneFooter, BagButton, Ic, PhoneCard, SearchRow, usePhoneScreen } from './parts';
import { FestiveDecor } from '../components/festive/Festive';

const OCCASIONS = [
  ['Bridal', '/bridal.html', 'edit-bridal'],
  ['Festive', '/festive.html', 'edit-festive'],
  ['Parties', '/occasions.html?occasion=parties', 'edit-parties'],
  ['Everyday', '/everyday.html', 'edit-everyday'],
  ['Accessories', '/accessories.html', 'edit-ornaments'],
  ['Styling Room', '/styling-room.html', 'edit-celebrations'],
];

export function PhoneHome() {
  usePhoneScreen();
  const [menu, setMenu] = useState(false);
  const ph = phoneHero();
  const trending = FEATURED_ORDER.map(saree).filter(Boolean).slice(0, 6);

  return (
    <main id="mainContent" className="ph ph-home" data-ctx="home">
      <div className="ph-hd">
        <button type="button" className="ph-ib" aria-label="Menu" aria-expanded={menu} onClick={() => setMenu((m) => !m)}>
          {Ic.menu}
        </button>
        <Link className="ph-logo" to="/" aria-label="Sopanam Drapes home">
          <LogoLockup className="ph-logo-svg" title="Sopanam Drapes" />
        </Link>
        <BagButton />
      </div>
      <FestiveDecor />
      {menu && (
        <>
          <div className="ph-scrim" onClick={() => setMenu(false)} />
          <div className="ph-drawer" role="dialog" aria-modal="true" aria-label="Menu">
            <div className="ph-drawer-top">
              <LogoLockup className="ph-logo-svg" title="Sopanam Drapes" />
              <button type="button" className="ph-ib sq" aria-label="Close menu" onClick={() => setMenu(false)}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </div>
            <div className="ph-drawer-links">
              {NAV.map(([to, label]) => (
                <Link key={to} to={to} onClick={() => setMenu(false)}>
                  {label}
                  <span aria-hidden="true">›</span>
                </Link>
              ))}
            </div>
          </div>
        </>
      )}

      <SearchRow />

      <div className="ph-seg">
        <b>Sarees</b>
        <Link to="/accessories.html">Accessories</Link>
      </div>

      <section className="ph-hero" aria-label={ph.headline.replace(/\n/g, ' ')}>
        <div className="ph-hero-t">
          {ph.tag && <p className="eyebrow">{ph.tag}</p>}
          <h1>
            <Headline text={ph.headline.replace(/\*/g, '')} />
          </h1>
          {ph.text && <p className="ph-hero-sub">{ph.text}</p>}
          <Link className="ph-cta" to={ph.link}>
            {ph.button}
          </Link>
        </div>
        <img src={ph.image} alt="" />
      </section>

      <div className="ph-sec">
        <h2>Shop by occasion</h2>
        <Link to="/occasions.html">See all</Link>
      </div>
      <div className="ph-cats">
        {OCCASIONS.map(([name, to, img]) => (
          <Link key={name} to={to} className="ph-cat">
            <img src={`img/${img}.jpg`} alt="" loading="lazy" />
            <span>{name}</span>
          </Link>
        ))}
      </div>

      <div className="ph-sec">
        <h2>Trending now</h2>
        <Link to="/occasions.html">See all</Link>
      </div>
      <div className="ph-grid">
        {trending.map((s) => (
          <PhoneCard key={s.id} s={s} />
        ))}
      </div>

      <Link className="ph-room" to="/styling-room.html">
        <span className="ph-room-i"><LogoMark /></span>
        <span>
          <b>Try it in the Styling Room</b>
          <small>Sakhi pairs accessories with any saree</small>
        </span>
        <span aria-hidden="true">→</span>
      </Link>
      <PhoneFooter />
    </main>
  );
}

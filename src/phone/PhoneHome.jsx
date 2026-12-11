import { useState } from 'react';
import { Link } from 'react-router-dom';
import { FEATURED_ORDER, saree } from '../data/catalog';
import { NAV } from '../data/pages';
import { Footer } from '../components/layout/Footer';
import { BagButton, Ic, PhoneCard, SearchRow, usePhoneScreen } from './parts';

const OCCASIONS = [
  ['Bridal', '/bridal.html', 'edit-bridal'],
  ['Festive', '/festive.html', 'edit-festive'],
  ['Parties', '/occasions.html', 'edit-parties'],
  ['Everyday', '/everyday.html', 'edit-everyday'],
  ['Ornaments', '/ornaments.html', 'edit-ornaments'],
  ['Celebrate', '/celebrations.html', 'edit-celebrations'],
];

export function PhoneHome() {
  usePhoneScreen();
  const [menu, setMenu] = useState(false);
  const trending = FEATURED_ORDER.map(saree).filter(Boolean).slice(0, 6);

  return (
    <main id="mainContent" className="ph ph-home" data-ctx="home">
      <div className="ph-hd">
        <button type="button" className="ph-ib" aria-label="Menu" aria-expanded={menu} onClick={() => setMenu((m) => !m)}>
          {Ic.menu}
        </button>
        <Link className="ph-logo" to="/" aria-label="Sopanam Drapes home">
          <span className="lg">S</span>
          <span>
            <b>SOPANAM</b>
            <small>DRAPES</small>
          </span>
        </Link>
        <BagButton />
      </div>
      {menu && (
        <nav className="ph-menu" aria-label="Main">
          {NAV.map(([to, label]) => (
            <Link key={to} to={to} onClick={() => setMenu(false)}>
              {label}
            </Link>
          ))}
        </nav>
      )}

      <SearchRow />

      <div className="ph-seg">
        <b>Sarees</b>
        <Link to="/ornaments.html">Ornaments</Link>
      </div>

      <section className="ph-hero" aria-label="Wedding season edit">
        <div className="ph-hero-t">
          <em>New in</em>
          <h1>
            Wedding
            <br />
            Season Edit
          </h1>
          <p>Silks woven to be remembered.</p>
          <Link className="ph-cta" to="/bridal.html">
            Shop now →
          </Link>
        </div>
        <img src="img/hero-bride-phone.jpg" alt="" />
      </section>

      <div className="ph-sec">
        <h2>Shop by occasion</h2>
        <Link to="/festive.html">See all</Link>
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
        <Link to="/festive.html">See all</Link>
      </div>
      <div className="ph-grid">
        {trending.map((s) => (
          <PhoneCard key={s.id} s={s} />
        ))}
      </div>

      <Link className="ph-room" to="/styling-room.html">
        <span className="ph-room-i">✦</span>
        <span>
          <b>Try it in the Styling Room</b>
          <small>Sakhi pairs ornaments with any saree</small>
        </span>
        <span aria-hidden="true">→</span>
      </Link>
      <Footer />
    </main>
  );
}

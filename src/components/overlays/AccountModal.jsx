import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useShop } from '../../context/ShopContext';
import { readJson } from '../../lib/storage';
import { fetchAccountDetails, fetchAccountOrders, googleEnabled } from '../../lib/googleAuth';
import { plural } from '../../lib/format';
import { CloseIcon } from '../icons';
import { SignInCard } from '../account/SignInCard';
import { mergeOrders, PROFILE_KEY, profileProgress } from '../account/accountData';
import { AddressesView, FavouritesView, LooksView, OrderCard, OrdersView, StyleProfileView, readSavedLooks } from '../account/views';
import { waLink } from '../../data/site';
import {
  BackGlyph,
  ChevronDownGlyph,
  ChevronGlyph,
  EyeGlyph,
  FloralCorner,
  ExitGlyph,
  HeartGlyph,
  WhatsAppGlyph,
  LooksGlyph,
  ArrowGlyph,
  ParcelGlyph,
  PinGlyph,
  PleatMark,
  ProfileGlyph,
  SparkGlyph,
  TruckGlyph,
} from '../account/glyphs';

const TITLES = {
  orders: 'My orders',
  favourites: 'Favourites',
  looks: 'Saved looks',
  profile: 'My style profile',
  addresses: 'Addresses',
};

const firstName = (n) => (n || '').trim().split(/\s+/)[0] || '';
const initialsOf = (n) =>
  (n || 'S')
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

/** Server data for a signed-in customer: orders, addresses, wishlist. Refetched each time the panel opens. */
function useAccountData(account, open) {
  const { mergeWish } = useShop();
  const [data, setData] = useState({ orders: [], addresses: [], loaded: false });
  const load = useCallback(() => {
    if (!account) return;
    Promise.all([fetchAccountOrders(), fetchAccountDetails()]).then(([orders, d]) => {
      setData({ orders, addresses: d.addresses, loaded: true });
      mergeWish(d.wishlist);
    });
  }, [account, mergeWish]);
  useEffect(() => {
    if (open && account) load();
    if (!account) setData({ orders: [], addresses: [], loaded: false });
  }, [open, account, load]);
  return [data, load];
}

function Hero({ account, lead, stats }) {
  if (account) {
    const name = account.name || lead?.name || 'there';
    const contact = account.email || (account.phone ? '+91 ' + String(account.phone).slice(-10).replace(/(\d{5})(\d{5})/, '$1 $2') : '');
    return (
      <div className="acct-hero signed">
        <div className="acct-id">
          <div className="acct-avatar" aria-hidden="true">
            {initialsOf(name)}
          </div>
          <div>
            <p className="acct-eyebrow">Welcome back</p>
            <h2 className="acct-name">{name}</h2>
            {contact && <p className="acct-contact">{contact}</p>}
          </div>
        </div>
        <dl className="acct-stats">
          {stats.map(([label, n, Icon]) => (
            <div key={label}>
              <Icon className="acct-stat-ic" />
              <dt>{label}</dt>
              <dd>{n}</dd>
            </div>
          ))}
        </dl>
      </div>
    );
  }
  const name = firstName(lead?.name);
  return (
    <div className="acct-hero">
      <PleatMark className="acct-hero-mark" />
      <p className="acct-eyebrow">The Sopanam Circle</p>
      <h2 className="acct-welcome">
        {name ? `Hello, ${name}.` : 'Step inside.'}
        <em>Your drapes, remembered.</em>
      </h2>
      <p className="acct-hero-p">Sign in to keep your looks, favourites and orders together, on every device.</p>
    </div>
  );
}

const PERKS = [
  [LooksGlyph, 'Looks you style, saved', 'Every look from the Styling Room and Sakhi, ready to add to your bag.'],
  [TruckGlyph, 'Track every order', 'From our atelier to your door, with updates on WhatsApp.'],
  [HeartGlyph, 'Favourites that follow you', 'Your saved sarees on your phone and your laptop.'],
];

function MenuRow({ icon: Icon, title, note, onClick }) {
  return (
    <li>
      <button type="button" className="acct-row" onClick={onClick}>
        <span className="acct-row-ic">
          <Icon />
        </span>
        <span className="acct-row-txt">
          <b>{title}</b>
          <small>{note}</small>
        </span>
        <ChevronGlyph className="acct-row-chev" />
      </button>
    </li>
  );
}

export function AccountModal() {
  const { overlay, closeOverlay, lead, orders: localOrders, wish, account, signOut } = useShop();
  const open = overlay === 'account';
  const [view, setView] = useState('home');
  const [data, reload] = useAccountData(account, open);
  const scroller = useRef(null);
  const closeBtn = useRef(null);

  // Re-read things Sakhi and the Styling Room keep in storage each time the panel opens.
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (open) {
      setTick((t) => t + 1);
      setTimeout(() => closeBtn.current?.focus({ focusVisible: false }), 40);
    } else setView('home');
  }, [open]);
  useEffect(() => {
    const onView = (e) => setView(e.detail);
    addEventListener('sd-account-view', onView);
    return () => removeEventListener('sd-account-view', onView);
  }, []);
  const looks = useMemo(() => (tick ? readSavedLooks() : []), [tick, view]);
  const profile = useMemo(() => (tick ? readJson(PROFILE_KEY, {}) : {}), [tick, view]);

  const allOrders = useMemo(() => mergeOrders(data.orders, localOrders), [data.orders, localOrders]);
  const latest = allOrders[0];
  const prog = profileProgress(profile);

  const go = (v) => {
    setView(v);
    scroller.current?.scrollTo({ top: 0 });
  };
  const askSakhi = () => {
    closeOverlay();
    setTimeout(() => window.dispatchEvent(new Event('sd-ask-sakhi')), 60);
  };

  const sub = view !== 'home';
  return (
    <div
      className="modal account-modal acct"
      id="accountModal"
      hidden={!open}
      role="dialog"
      aria-modal="true"
      aria-labelledby="accountModalTitle"
      onClick={(e) => e.target === e.currentTarget && closeOverlay()}
    >
      <div className={'acct-box' + (sub ? ' sub' : '')} ref={scroller}>
        <div className="acct-bar">
          {sub ? (
            <button type="button" className="acct-iconbtn" aria-label="Back to my account" onClick={() => go('home')}>
              <BackGlyph />
            </button>
          ) : (
            <span className="acct-bar-k">
              {account && (
                <span className="acct-bar-av" aria-hidden="true">
                  {initialsOf(account.name || lead?.name)}
                </span>
              )}
              My Account
              <ChevronDownGlyph className="acct-bar-chev" />
            </span>
          )}
          <h3 id="accountModalTitle" className={sub ? 'acct-bar-title' : 'sr-only'}>
            {sub ? TITLES[view] : 'My Account'}
          </h3>
          <button ref={closeBtn} className="acct-iconbtn" type="button" aria-label="Close account" onClick={closeOverlay}>
            <CloseIcon />
          </button>
        </div>

        {view === 'home' && (
          <div className="acct-home" key="home">
            <Hero
              account={account}
              lead={lead}
              stats={[
                ['Orders', allOrders.length, ParcelGlyph],
                ['Favourites', wish.size, HeartGlyph],
                ['Looks', looks.length, EyeGlyph],
              ]}
            />

            {!account && googleEnabled && <SignInCard />}

            {!account && (
              <ul className="acct-perks">
                {PERKS.map(([Icon, title, body]) => (
                  <li key={title}>
                    <span className="acct-perk-ic">
                      <Icon />
                    </span>
                    <div>
                      <b>{title}</b>
                      <p>{body}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            {latest && (
              <div className="acct-section">
                <div className="acct-section-head">
                  <h3>Latest order</h3>
                  <button type="button" className="acct-link" onClick={() => go('orders')}>
                    View all
                  </button>
                </div>
                <OrderCard order={latest} compact />
              </div>
            )}

            <div className="acct-section">
              {!account && <h3 className="acct-section-k">On this device</h3>}
              <ul className="acct-menu">
                <MenuRow
                  icon={ParcelGlyph}
                  title="My Orders"
                  note={allOrders.length ? plural(allOrders.length, 'order', 'orders') + ' · track and get help' : 'Track every parcel'}
                  onClick={() => go('orders')}
                />
                <MenuRow icon={HeartGlyph} title="Favourites" note={wish.size ? plural(wish.size, 'saree', 'sarees') + ' saved' : 'Tap the heart on any saree'} onClick={() => go('favourites')} />
                <MenuRow
                  icon={LooksGlyph}
                  title="Saved Looks"
                  note={looks.length ? plural(looks.length, 'look', 'looks') + ' from the Styling Room' : 'Looks you style with Sakhi'}
                  onClick={() => go('looks')}
                />
                <MenuRow
                  icon={ProfileGlyph}
                  title="My Style Profile"
                  note={prog.done ? `${prog.done} of ${prog.total} answered` : 'Colours, skin tone, height and more'}
                  onClick={() => go('profile')}
                />
                {account && (
                  <MenuRow
                    icon={PinGlyph}
                    title="Addresses"
                    note={data.addresses.length ? plural(data.addresses.length, 'address', 'addresses') + ' saved' : 'Save one for faster checkout'}
                    onClick={() => go('addresses')}
                  />
                )}
              </ul>
            </div>

            <button type="button" className="acct-sakhi" onClick={askSakhi}>
              <img className="acct-sakhi-img" src="img/SA00005.jpg" alt="" loading="lazy" />
              <span className="acct-sakhi-ic">
                <SparkGlyph />
              </span>
              <span className="acct-sakhi-txt">
                <small>Your personal stylist</small>
                <b>Ask Sakhi what to wear</b>
                <span>Tell her the occasion, and she&apos;ll build the look.</span>
              </span>
              <span className="acct-sakhi-go">
                <ArrowGlyph />
              </span>
            </button>

            <div className="acct-foot">
              <a href={waLink() || undefined} target="_blank" rel="noopener noreferrer" className="acct-foot-link">
                <WhatsAppGlyph /> Help on WhatsApp
              </a>
              {account && (
                <button type="button" className="acct-foot-link" onClick={signOut}>
                  <ExitGlyph /> Sign out
                </button>
              )}
            </div>
            <FloralCorner className="acct-floral" />
          </div>
        )}

        {sub && (
          <div className="acct-view" key={view}>
            {view === 'orders' && <OrdersView orders={allOrders} onClose={closeOverlay} />}
            {view === 'favourites' && <FavouritesView onClose={closeOverlay} />}
            {view === 'looks' && <LooksView onClose={closeOverlay} />}
            {view === 'profile' && <StyleProfileView />}
            {view === 'addresses' && <AddressesView addresses={data.addresses} reload={reload} />}
            {!account && googleEnabled && view !== 'profile' && (
              <p className="acct-fine acct-view-note">
                Saved on this device.{' '}
                <button type="button" className="acct-link" onClick={() => go('home')}>
                  Sign in
                </button>{' '}
                to keep them everywhere.
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

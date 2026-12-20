import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useShop } from '../../context/ShopContext';
import { fetchAccountDetails, fetchAccountOrders, googleEnabled } from '../../lib/googleAuth';
import { CloseIcon } from '../icons';
import { SignInCard } from '../account/SignInCard';
import { mergeOrders } from '../account/accountData';
import { AddressesView, FavouritesView, LooksView, OrderCard, OrdersView, StyleProfileView, readSavedLooks } from '../account/views';
import { LogoMark } from '../brand/Logo';
import { waLink } from '../../data/site';
import { BackGlyph, ChevronGlyph, ExitGlyph, HeartGlyph, LooksGlyph, ParcelGlyph, PinGlyph, ProfileGlyph, WhatsAppGlyph } from '../account/glyphs';

const TITLES = {
  orders: 'My orders',
  favourites: 'Favourites',
  looks: 'Saved looks',
  profile: 'My style profile',
  addresses: 'Addresses',
};

/** Light panel on phones (always) and on desktop when the site is in light mode. */
const isLightPanel = () => {
  if (typeof window === 'undefined') return false;
  if (matchMedia('(max-width: 640px)').matches) return true;
  const t = document.documentElement.dataset.theme;
  return t ? t === 'light' : !matchMedia('(prefers-color-scheme: dark)').matches;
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

/** One tile in the 2x2 shortcut grid, Flipkart style: icon, label, count. */
function Tile({ icon: Icon, label, count, onClick }) {
  return (
    <button type="button" className="acct-tile" onClick={onClick}>
      <Icon className="acct-tile-ic" />
      <span>{label}</span>
      {count > 0 && <b className="acct-tile-n">{count}</b>}
    </button>
  );
}

/** One plain row in the list under the tiles: icon, label, chevron. */
function Row({ icon: Icon, label, onClick, href }) {
  const inner = (
    <>
      <Icon className="acct-li-ic" />
      <span>{label}</span>
      <ChevronGlyph className="acct-li-chev" />
    </>
  );
  return (
    <li>
      {href ? (
        <a className="acct-li" href={href} target="_blank" rel="noopener noreferrer">
          {inner}
        </a>
      ) : (
        <button type="button" className="acct-li" onClick={onClick}>
          {inner}
        </button>
      )}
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

  const allOrders = useMemo(() => mergeOrders(data.orders, localOrders), [data.orders, localOrders]);
  const latest = allOrders[0];
  const who = account?.name || lead?.name || '';
  const greeting = who ? `Hello, ${account ? who : firstName(who)}` : 'Hello';
  const contact = account
    ? account.email || (account.phone ? '+91 ' + String(account.phone).slice(-10).replace(/(\d{5})(\d{5})/, '$1 $2') : '')
    : '';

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
      className={'modal account-modal acct' + (open && isLightPanel() ? ' acct-light' : '')}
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
            <span className="acct-bar-k">My Account</span>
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
            <div className="acct-greet">
              <span className="acct-greet-av" aria-hidden="true">
                {account ? initialsOf(account.name || lead?.name) : <LogoMark />}
              </span>
              <div>
                <h2>{greeting}</h2>
                <p>{account ? contact : 'Sign in to see your orders on any device.'}</p>
              </div>
            </div>

            {!account && googleEnabled && <SignInCard />}

            <div className="acct-tiles">
              <Tile icon={ParcelGlyph} label="Orders" count={allOrders.length} onClick={() => go('orders')} />
              <Tile icon={HeartGlyph} label="Favourites" count={wish.size} onClick={() => go('favourites')} />
              <Tile icon={LooksGlyph} label="Saved looks" count={looks.length} onClick={() => go('looks')} />
              <Tile icon={ProfileGlyph} label="Style profile" onClick={() => go('profile')} />
            </div>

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

            <ul className="acct-list">
              {account && <Row icon={PinGlyph} label="Addresses" onClick={() => go('addresses')} />}
              <Row icon={LogoMark} label="Ask Sakhi, your stylist" onClick={askSakhi} />
              <Row icon={WhatsAppGlyph} label="Help on WhatsApp" href={waLink() || undefined} />
              {account && <Row icon={ExitGlyph} label="Sign out" onClick={signOut} />}
            </ul>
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

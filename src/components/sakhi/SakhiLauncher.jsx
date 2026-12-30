import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { LogoMark } from '../brand/Logo';
import { useShop } from '../../context/ShopContext';
import { pageName } from '../../lib/pageName';
import { readString, writeString } from '../../lib/storage';
import { SAKHI_VERSION, pieceInView, sakhiUrl } from './sakhiUrl';

/**
 * "Ask Sakhi" on every page. Opens Sakhi (public/stylist.html) in a side drawer;
 * in the Styling Room it switches the room's panel to Sakhi instead.
 */
export function SakhiLauncher() {
  const { pathname, search } = useLocation();
  const page = pageName(pathname);
  const item = pieceInView(page, search);
  const { reloadBag, openCheckout } = useShop();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [tease, setTease] = useState(false);
  const frameRef = useRef(null);
  const buttonRef = useRef(null);

  const tell = useCallback(() => {
    try {
      frameRef.current?.contentWindow?.postMessage({ type: 'sd-context', ctx: window.SD_CTX || null }, location.origin);
    } catch {
      // frame not ready
    }
  }, []);

  useEffect(() => {
    addEventListener('sd-ctx', tell);
    return () => removeEventListener('sd-ctx', tell);
  }, [tell]);

  const dropTease = useCallback(() => {
    setTease(false);
    writeString('sk-tease', '1', 'session');
  }, []);

  const close = useCallback(() => {
    setDrawerOpen(false);
    document.documentElement.style.overflow = '';
    buttonRef.current?.focus();
  }, []);

  const open = useCallback(() => {
    dropTease();
    if (page === 'styling-room') {
      window.dispatchEvent(new Event('sd-open-sakhi'));
      return;
    }
    if (innerWidth < 600) {
      location.href = sakhiUrl({ from: page, item });
      return;
    }
    setDrawerOpen(true);
    document.documentElement.style.overflow = 'hidden';
  }, [page, item, dropTease]);

  // Other parts of the site (My Account) can open Sakhi without knowing how she is shown.
  useEffect(() => {
    addEventListener('sd-ask-sakhi', open);
    return () => removeEventListener('sd-ask-sakhi', open);
  }, [open]);

  // One gentle nudge per visit: after the shopper has looked around for a bit,
  // shown for a few seconds, then gone for the rest of the visit even if ignored.
  useEffect(() => {
    if (readString('sk-tease', 'session')) return;
    let hide;
    let show;
    const go = () => {
      // The bubble sits in the bottom right corner. While the shop's promises are there, wait for the shopper to scroll on.
      const covered = [...document.querySelectorAll('[data-keep-clear]')].some((el) => {
        const r = el.getBoundingClientRect();
        return r.height > 0 && r.bottom > innerHeight - 190 && r.top < innerHeight;
      });
      if (covered) {
        show = setTimeout(go, 2500);
        return;
      }
      setTease(true);
      writeString('sk-tease', '1', 'session');
      const away = () => setTease(false);
      // Scrolling moves the page under the bubble, so it steps aside.
      addEventListener('scroll', away, { once: true, passive: true });
      hide = setTimeout(away, 7000);
    };
    show = setTimeout(go, 12000);
    return () => {
      clearTimeout(show);
      clearTimeout(hide);
    };
  }, []);

  useEffect(() => {
    if (drawerOpen) setTimeout(() => frameRef.current?.focus(), 50);
  }, [drawerOpen]);

  // Messages from Sakhi's iframe.
  useEffect(() => {
    function onMessage(e) {
      if (e.origin !== location.origin || !e.data) return;
      if (e.data.type === 'sd-close') close();
      if (e.data.type === 'sd-bag') reloadBag();
      if (e.data.type === 'sd-checkout') {
        close();
        reloadBag();
        openCheckout();
      }
    }
    function onKey(e) {
      if (e.key === 'Escape' && drawerOpen) close();
    }
    addEventListener('message', onMessage);
    document.addEventListener('keydown', onKey);
    return () => {
      removeEventListener('message', onMessage);
      document.removeEventListener('keydown', onKey);
    };
  }, [close, reloadBag, openCheckout, drawerOpen]);

  // Leaving the page closes the drawer.
  useEffect(() => {
    setDrawerOpen(false);
    document.documentElement.style.overflow = '';
  }, [pathname]);

  const theme = document.documentElement.dataset.theme;

  return (
    <>
      <button
        ref={buttonRef}
        className={`sk-launch${tease ? ' sd-breathe' : ''}`}
        type="button"
        aria-haspopup="dialog"
        aria-label="Ask Sakhi, your personal stylist"
        hidden={drawerOpen}
        onClick={open}
      >
        <span className="mono" aria-hidden="true">
          <LogoMark />
        </span>
        <span className="txt">Ask Sakhi</span>
      </button>
      {tease && !drawerOpen && (
        <div
          className="sk-tease"
          role="status"
          onClick={(e) => {
            const dismissed = e.target.closest('button');
            dropTease();
            if (!dismissed) open();
          }}
        >
          <b>Not sure what suits you?</b>I can style a full look for you in 4 taps.
          <button type="button" aria-label="Dismiss">
            ×
          </button>
        </div>
      )}
      {drawerOpen && (
        <>
          <div className="sk-dscrim" onClick={close} />
          <div className="sk-drawer" role="dialog" aria-label="Sakhi, your stylist">
            <iframe
              ref={frameRef}
              title="Sakhi, your stylist"
              src={sakhiUrl({ embed: 1, v: SAKHI_VERSION, from: page, item, theme })}
              onLoad={tell}
            />
          </div>
        </>
      )}
    </>
  );
}

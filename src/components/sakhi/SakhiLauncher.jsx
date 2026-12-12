import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { ORN, saree } from '../../data/catalog';
import { SAKHI_LINES } from '../../data/pages';
import { useShop } from '../../context/ShopContext';
import { pageName } from '../../lib/pageName';
import { readString, writeString } from '../../lib/storage';
import { SAKHI_VERSION, sakhiUrl } from './sakhiUrl';

/** Subtitle under "Ask Sakhi": follows what the shopper is looking at. */
function lineFor(ctx, base) {
  if (!ctx) return base;
  const sareeName = (id) => saree(id)?.name.replace(/ Saree$/, '') || '';
  const ornName = (id) => ORN[id]?.name || '';
  if (ctx.section === 'room') return 'Your styling companion';
  if (ctx.focus?.kind === 'saree' && sareeName(ctx.focus.id)) return 'Ask about the ' + sareeName(ctx.focus.id);
  if (ctx.focus?.kind === 'orn' && ornName(ctx.focus.id)) return 'Ask about the ' + ornName(ctx.focus.id).replace(/, set of \d/, '');
  if (ctx.section === 'jewellery') return 'Which of these suit you?';
  if (ctx.section === 'look' && ctx.lead && sareeName(ctx.lead)) return 'Ask about this ' + sareeName(ctx.lead) + ' look';
  if (ctx.section === 'catalogue') return ctx.page === 'ornaments' ? 'Help me pick accessories' : 'Help me choose from these';
  if (ctx.section === 'festivals') return 'What should I wear for my festival?';
  return base;
}

/**
 * "Ask Sakhi" on every page. Opens Sakhi (public/stylist.html) in a side drawer;
 * in the Styling Room it switches the room's panel to Sakhi instead.
 */
export function SakhiLauncher() {
  const { pathname } = useLocation();
  const page = pageName(pathname);
  const base = SAKHI_LINES[page] || 'Your personal stylist';
  const { reloadBag, openCheckout } = useShop();
  const [ctx, setCtx] = useState(() => window.SD_CTX || null);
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
    const onCtx = (e) => {
      setCtx(e.detail);
      tell();
    };
    addEventListener('sd-ctx', onCtx);
    return () => removeEventListener('sd-ctx', onCtx);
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
      location.href = `stylist.html?from=${page}`;
      return;
    }
    setDrawerOpen(true);
    document.documentElement.style.overflow = 'hidden';
  }, [page, dropTease]);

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
    const show = setTimeout(() => {
      setTease(true);
      writeString('sk-tease', '1', 'session');
      hide = setTimeout(() => setTease(false), 7000);
    }, 12000);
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
          S
        </span>
        <span className="txt">
          Ask Sakhi<small>{lineFor(ctx, base)}</small>
        </span>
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
              src={sakhiUrl({ embed: 1, v: SAKHI_VERSION, from: page, theme })}
              onLoad={tell}
            />
          </div>
        </>
      )}
    </>
  );
}

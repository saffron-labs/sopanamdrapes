import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useShop } from '../../context/ShopContext';
import { useBackClose } from '../../lib/backClose';
import { AccountModal } from './AccountModal';
import { BagDrawer } from './BagDrawer';
import { CheckoutModal } from './CheckoutModal';
import { LeadModal } from './LeadModal';
import { SearchModal } from './SearchModal';

/** Bag, search, account, checkout, the WhatsApp prompt and the toast. */
export function Overlays() {
  const { overlay, closeOverlay, openCheckout, leadPrompt, closeLead, toastMsg } = useShop();
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const open = !!overlay || !!leadPrompt;
  useBackClose(open, () => (leadPrompt ? closeLead(false) : closeOverlay()));

  // The page behind an open panel stays still.
  useEffect(() => {
    if (!open) return undefined;
    const root = document.documentElement;
    const bar = innerWidth - root.clientWidth;
    root.classList.add('sd-lock');
    root.style.setProperty('--sd-bar', `${bar}px`);
    return () => root.classList.remove('sd-lock');
  }, [open]);

  // Following a link out of a panel closes it. Keep this above the checkout link below, which opens one on arrival.
  useEffect(() => closeOverlay(), [pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  // Sakhi's own page sends its bag here: /index.html?checkout=1
  useEffect(() => {
    const q = new URLSearchParams(search);
    if (q.get('checkout') !== '1') return;
    q.delete('checkout');
    navigate({ pathname, search: q.toString() }, { replace: true });
    openCheckout();
  }, [pathname, search, navigate, openCheckout]);

  useEffect(() => {
    function onKey(e) {
      if (e.key !== 'Escape') return;
      if (leadPrompt) return closeLead(true);
      if (document.body.classList.contains('filters-open')) return; // the filter panel closes itself
      closeOverlay();
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [leadPrompt, closeLead, closeOverlay]);

  return (
    <>
      <div className="scrim" id="scrim" hidden={!overlay} onClick={closeOverlay} />
      <BagDrawer />
      <SearchModal />
      <AccountModal />
      <CheckoutModal />
      <LeadModal />
      <div className="toast" id="toast" hidden={!toastMsg.visible} role="status">
        {toastMsg.text}
      </div>
    </>
  );
}

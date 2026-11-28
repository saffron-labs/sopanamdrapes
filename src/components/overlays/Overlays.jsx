import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useShop } from '../../context/ShopContext';
import { AccountModal } from './AccountModal';
import { BagDrawer } from './BagDrawer';
import { CheckoutModal } from './CheckoutModal';
import { LeadModal } from './LeadModal';
import { SearchModal } from './SearchModal';

/** Bag, search, account, checkout, the WhatsApp prompt and the toast. */
export function Overlays() {
  const { overlay, closeOverlay, leadPrompt, closeLead, toastMsg } = useShop();
  const { pathname } = useLocation();

  // Following a link out of a panel closes it.
  useEffect(() => closeOverlay(), [pathname]); // eslint-disable-line react-hooks/exhaustive-deps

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

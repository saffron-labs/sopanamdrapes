import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ORN, saree, soldOut } from '../data/catalog';
import { lookItem } from '../lib/looks';
import { submitLead, track } from '../lib/track';
import { readJson, readString, writeJson, writeString } from '../lib/storage';
import { accountsEnabled, fetchSession, signInWithGoogleCredential, signOutSession } from '../lib/googleAuth';

/**
 * Shop state shared by every page: bag, wishlist, the shopper's WhatsApp details ("lead"),
 * orders, which overlay is open, and the toast.
 *
 * Storage keys match the live site and Sakhi (public/assets/stylist.js), which reads and
 * writes the same `sd-bag` from its iframe.
 */
const ShopContext = createContext(null);

export function ShopProvider({ children }) {
  const [bag, setBag] = useState(() => readJson('sd-bag', []));
  const [wish, setWish] = useState(() => new Set(readJson('sd-wish', [])));
  const [lead, setLeadState] = useState(() => readJson('sd-lead', null));
  const [orders, setOrders] = useState(() => readJson('sd-orders', []));
  /** Signed-in customer from the API ({ name, email, phone }) or null. Only ever set where the API exists. */
  const [account, setAccount] = useState(null);
  /** 'bag' | 'search' | 'account' | 'checkout' | null */
  const [overlay, setOverlay] = useState(null);
  /** WhatsApp prompt: { kind: 'hold' | 'send' } or null */
  const [leadPrompt, setLeadPrompt] = useState(null);
  const leadNext = useRef(null);
  const [toastMsg, setToastMsg] = useState({ text: '', visible: false });
  const toastTimer = useRef(0);

  useEffect(() => writeJson('sd-bag', bag), [bag]);
  useEffect(() => writeJson('sd-wish', [...wish]), [wish]);

  // Pick up an existing session (the cookie outlives the tab).
  useEffect(() => {
    if (!accountsEnabled) return;
    fetchSession().then(setAccount);
  }, []);

  const toast = useCallback((text) => {
    setToastMsg({ text, visible: true });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastMsg((t) => ({ ...t, visible: false })), 2800);
  }, []);

  const signInWithGoogle = useCallback(
    async (credential) => {
      try {
        const customer = await signInWithGoogleCredential(credential);
        setAccount(customer);
        toast(`Welcome, ${(customer.name || 'there').split(' ')[0]}`);
      } catch (e) {
        toast(e.message);
      }
    },
    [toast]
  );

  /** Called after a WhatsApp OTP sign-in succeeds. */
  const signedIn = useCallback(
    (customer) => {
      setAccount(customer);
      toast(`Welcome, ${(customer?.name || 'there').split(' ')[0]}`);
    },
    [toast]
  );

  const signOut = useCallback(async () => {
    await signOutSession();
    setAccount(null);
    toast('Signed out');
  }, [toast]);

  const setLead = useCallback((patch) => {
    setLeadState((current) => {
      const next = { ...(current || {}), ...patch };
      writeJson('sd-lead', next);
      return next;
    });
  }, []);

  const openLead = useCallback((kind, next) => {
    leadNext.current = next || null;
    setLeadPrompt({ kind });
  }, []);

  const closeLead = useCallback((runNext = true) => {
    setLeadPrompt(null);
    const next = leadNext.current;
    leadNext.current = null;
    if (next && runNext) next();
  }, []);

  /** After adding to the bag: ask once per visit for WhatsApp, then show the bag. */
  const afterAdd = useCallback(
    (msg) => {
      const asked = !!readString('sd-lead-asked', 'session');
      if (!readJson('sd-lead', null) && !asked) {
        writeString('sd-lead-asked', '1', 'session');
        openLead('hold', () => setOverlay('bag'));
      } else {
        setOverlay('bag');
        if (msg) toast(msg);
      }
    },
    [openLead, toast]
  );

  const addItem = useCallback(
    (item, msg) => {
      setBag((current) => [...current, item]);
      track('add_to_cart', {
        pid: item.sid || item.oid,
        label: item.names?.[0] || (item.sid ? saree(item.sid)?.name : undefined),
        valuePaise: Math.round((item.total || 0) * 100),
      });
      afterAdd(msg);
    },
    [afterAdd]
  );

  const addOrnament = useCallback(
    (id) => {
      const o = ORN[id];
      if (soldOut(o)) return toast(`${o.name} is sold out for now`);
      if (o) addItem({ kind: 'orn', oid: id, names: [o.name], total: o.eff }, `${o.name} added`);
    },
    [addItem, toast]
  );

  const addSareeOnly = useCallback(
    (id) => {
      const s = saree(id);
      if (soldOut(s)) return toast('This saree is sold out for now');
      if (s) addItem({ sid: s.id, names: [], total: s.eff }, 'Saree added to your bag');
    },
    [addItem, toast]
  );

  const addLook = useCallback(
    (sareeId, sel) => {
      const s = saree(sareeId);
      const gone = [s, ...Object.values(sel || {}).map((id) => ORN[id])].find(soldOut);
      if (gone) return toast(`${gone.name} is sold out for now. Swap it to add this look`);
      if (s) addItem(lookItem(s, sel), 'Look added to your bag');
    },
    [addItem, toast]
  );

  const removeItem = useCallback((index) => setBag((current) => current.filter((_, i) => i !== index)), []);

  /** Sakhi changed the bag from its iframe. */
  const reloadBag = useCallback(() => setBag(readJson('sd-bag', [])), []);

  const toggleWish = useCallback(
    (id) => {
      const added = !wish.has(id);
      setWish((current) => {
        const next = new Set(current);
        if (added) next.add(id);
        else next.delete(id);
        return next;
      });
      toast(added ? 'Saved to wishlist' : 'Removed from wishlist');
      return added;
    },
    [wish, toast]
  );

  /** Adds favourites saved on the account (another device) to this browser's list, quietly. */
  const mergeWish = useCallback((ids) => {
    if (!ids?.length) return;
    setWish((current) => (ids.every((id) => current.has(id)) ? current : new Set([...current, ...ids])));
  }, []);

  const openCheckout = useCallback(() => {
    if (!readJson('sd-bag', []).length) {
      toast('Your bag is empty');
      return;
    }
    track('begin_checkout');
    setOverlay('checkout');
  }, [toast]);

  /** The bag became an order. An order the server saved is shown from the server, so only a browser-only order is kept here. */
  const placeOrder = useCallback(
    (order, { onServer = false } = {}) => {
      if (!onServer) {
        setOrders((current) => {
          const next = [order, ...current];
          writeJson('sd-orders', next);
          return next;
        });
      }
      setLead({ name: order.customer.name, phone: order.customer.phone });
      track('purchase', { valuePaise: Math.round((order.total || 0) * 100) });
      submitLead({ name: order.customer.name, phone: order.customer.phone, via: 'order', converted: true, valuePaise: Math.round((order.total || 0) * 100) });
      setBag([]);
    },
    [setLead]
  );

  const value = useMemo(
    () => ({
      bag,
      wish,
      lead,
      orders,
      account,
      signInWithGoogle,
      signedIn,
      signOut,
      mergeWish,
      overlay,
      setOverlay,
      closeOverlay: () => setOverlay(null),
      leadPrompt,
      openLead,
      closeLead,
      setLead,
      toast,
      toastMsg,
      addOrnament,
      addSareeOnly,
      addLook,
      removeItem,
      reloadBag,
      afterAdd,
      toggleWish,
      openCheckout,
      placeOrder,
    }),
    [bag, wish, lead, orders, account, signInWithGoogle, signedIn, signOut, mergeWish, overlay, leadPrompt, openLead, closeLead, setLead, toast, toastMsg, addOrnament, addSareeOnly, addLook, removeItem, reloadBag, afterAdd, toggleWish, openCheckout, placeOrder]
  );

  return <ShopContext.Provider value={value}>{children}</ShopContext.Provider>;
}

// eslint-disable-next-line react/only-export-components
export function useShop() {
  const ctx = useContext(ShopContext);
  if (!ctx) throw new Error('useShop must be used within a ShopProvider');
  return ctx;
}

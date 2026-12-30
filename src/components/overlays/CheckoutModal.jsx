import { useEffect, useRef, useState } from 'react';
import { ORN, RULES, saree, sareeSrc, ornSrc } from '../../data/catalog';
import { useShop } from '../../context/ShopContext';
import { inr } from '../../lib/format';
import { CloseIcon } from '../icons';
import { DepotOrderButton } from './DepotOrderButton';
import { waLink } from '../../data/site';
import { estimate, shortDate } from '../../lib/delivery';
import { SignInOptions } from '../account/SignInCard';
import {
  CheckoutError, STATES, addressId, createOrder, dropUnpaidOrder, lineTotals, newKey, payOnline, quoteBag, savedAddresses, serverCheckout, stateForPin, verifyPayment,
} from '../../lib/checkout';

const newOrderId = () => 'SD-2026-' + Math.floor(1000 + Math.random() * 9000);

/** [value, title, description, label on the order] */
const PAY_METHODS = [
  ['upi', 'UPI', 'Google Pay, PhonePe, Paytm', 'UPI'],
  ['card', 'Credit or debit card', 'Visa, Mastercard, RuPay', 'Credit or debit card'],
  ['cod', 'Cash on delivery', 'Pay when your parcel arrives', 'Cash on delivery'],
];
const serverMethod = (pay) => (pay === 'cod' ? 'cod' : 'online');

const EMPTY_FORM = { name: '', phone: '', pin: '', address: '', city: '', state: '', needBy: '' };

const rupees = (paise) => inr(Math.round(paise / 100));
const last10 = (phone) => (phone || '').replace(/\D/g, '').slice(-10);

/** What is wrong with the delivery details, as [message, field], or null when they are complete. */
function detailsProblem(f, live) {
  if (!f.name.trim()) return ['Please enter your full name', 'name'];
  if (!/^[6-9]\d{9}$/.test(f.phone.trim())) return ['Enter the 10-digit number you use on WhatsApp', 'phone'];
  if (!/^[1-9][0-9]{5}$/.test(f.pin.trim())) return ['Please enter a valid 6-digit India PIN code', 'pin'];
  if (!f.address.trim()) return ['Please enter your delivery address', 'address'];
  if (live && !f.city.trim()) return ['Please enter your town or city', 'city'];
  if (live && !f.state.trim()) return ['Please choose your state', 'state'];
  return null;
}

/** The order in one line: photo, how many items, total. Pressing it opens the items and the prices. */
function OrderRow({ bag, quote, total }) {
  const lines = quote ? lineTotals(quote) : [];
  const price = (b, i) => (quote && lines[i] != null ? rupees(lines[i]) : inr(b.total));
  const src = (b) => (b.kind === 'orn' ? ornSrc(b.oid) : sareeSrc(b.sid));
  const name = (b) => (b.kind === 'orn' ? ORN[b.oid]?.name : saree(b.sid)?.name);
  if (!bag.length) return null;
  return (
    <details className="co-order" id="checkoutSummary">
      <summary>
        <img src={src(bag[0])} alt="" />
        <span className="co-order-words">
          <b>
            {bag.length} {bag.length === 1 ? 'item' : 'items'}
          </b>
          <small>{bag.length === 1 ? name(bag[0]) : `${name(bag[0])} and ${bag.length - 1} more`}</small>
        </span>
        <b className="co-order-total">{inr(total)}</b>
        <svg className="co-chev" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </summary>
      <ul className="co-lines">
        {bag.map((b, i) => (
          <li key={i}>
            <span>
              {name(b)}
              {b.kind !== 'orn' && <small>{b.names?.length ? b.names.join(' · ') : 'Saree only'}</small>}
            </span>
            <b>{price(b, i)}</b>
          </li>
        ))}
      </ul>
      {quote?.savingsPaise > 0 && <p className="co-save">You save {rupees(quote.savingsPaise)} on this order</p>}
    </details>
  );
}

/** Only what changes the price: discounts, shipping when it is charged, and the cash fee. Nothing to show most of the time. */
function PriceChanges({ quote }) {
  const rows = [
    ['Look discount', -quote.bundleDiscountPaise],
    [`Code ${quote.promoCode}`, -quote.promoDiscountPaise],
    ['Shipping', quote.shippingPaise],
    ['Cash on delivery fee', quote.codFeePaise],
  ].filter(([, paise]) => paise);
  if (!rows.length) return null;
  return (
    <dl className="co-prices">
      {[['Items', quote.subtotalPaise], ...rows, ['Total', quote.totalPaise]].map(([label, paise]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{paise < 0 ? `−${rupees(-paise)}` : rupees(paise)}</dd>
        </div>
      ))}
    </dl>
  );
}

/** What the shopper is told about payment once the order exists. */
function paymentLine(order) {
  if (order.payVal === 'cod') return 'Your order is confirmed';
  if (order.paid === 'paid') return 'Payment received and your order is confirmed';
  if (order.paid === 'processing') return 'We have your payment and are confirming it with your bank';
  // The static site has no payment gateway behind it.
  return 'We have your order request and will message you to complete the payment';
}

function Confirmation({ order, onViewOrders }) {
  const { id, items, total, customer, payVal, paymentMethod } = order;
  const lines = items
    .map((b) =>
      b.kind === 'orn'
        ? `• ${ORN[b.oid]?.name || 'Accessory'}`
        : `• ${saree(b.sid)?.name || 'Saree'}${b.names?.length ? ' + ' + b.names.join(', ') : ''}`
    )
    .join('\n');
  const waText = `Hi Sopanam Drapes, I just placed order ${id}.\n${lines}\nTotal: ${inr(total)}\nPayment: ${paymentMethod}\nName: ${customer.name}, PIN ${customer.pincode}`;

  return (
    <div className="order-confirmed" id="orderConfirmed">
      <div className="checkmark-circle">✓</div>
      <h2>Order placed</h2>
      <p className="lead-confirm">
        Thank you, {customer.name.split(' ')[0]}. {paymentLine(order)}. We will use +91 {customer.phone} for your delivery.
      </p>
      <div className="order-ref-pill">{id}</div>
      <ol className="co-next">
        <li>
          <b>Next</b>
          <span>Your pieces are checked and packed.</span>
        </li>
        <li>
          <b>Within {RULES.delivery.dispatchDays} working {RULES.delivery.dispatchDays === 1 ? 'day' : 'days'}</b>
          <span>Your parcel leaves our store. The tracking number shows under My orders.</span>
        </li>
        <li>
          <b>Delivery</b>
          <span>At your door {order.estDelivery ? `in ${order.estDelivery}` : 'soon after'}{payVal === 'cod' ? ', pay in cash on arrival' : ''}.</span>
        </li>
      </ol>
      <div className="co-total">
        <span>
          {items.length} {items.length === 1 ? 'item' : 'items'} · {paymentMethod}
        </span>
        <b>{inr(total)}</b>
      </div>
      <div className="confirm-actions">
        <a className="btn co-wa" href={waLink(waText) || undefined} target="_blank" rel="noopener noreferrer">
          Message us on WhatsApp
        </a>
        <button className="btn ghost" type="button" onClick={onViewOrders}>
          View my orders
        </button>
      </div>
    </div>
  );
}

/** Checkout needs an account on the live site: the order, its payment and its updates belong to a verified number. */
function SignInStep({ phone }) {
  const { signInWithGoogle, signedIn } = useShop();
  return (
    <div className="co-part co-signin acct">
      <h4>Sign in to place your order</h4>
      <p className="co-lede">
        {RULES.phoneSignIn ? 'We send a one-time code to your WhatsApp. Your order stays with that number.' : 'Your order is saved in your account, so you can follow it any time.'}
      </p>
      <SignInOptions onGoogle={signInWithGoogle} onPhone={signedIn} defaultPhone={phone} startOpen />
    </div>
  );
}

export function CheckoutModal() {
  const { overlay, setOverlay, closeOverlay, bag, lead, toast, placeOrder, account } = useShop();
  const open = overlay === 'checkout';
  const live = serverCheckout;
  const [form, setForm] = useState(EMPTY_FORM);
  // The server says whether online payment is set up. Until it is, UPI and cards stay visible as coming soon.
  const onlineOk = !live || RULES.onlinePayments;
  const [pay, setPay] = useState(onlineOk ? 'upi' : 'cod');
  /** promo: the code in use; promoDraft: what is typed in the box. */
  const [promo, setPromo] = useState('');
  const [promoDraft, setPromoDraft] = useState('');
  const [promoErr, setPromoErr] = useState('');
  const [placed, setPlaced] = useState(null);
  const [quote, setQuote] = useState(null);
  const [quoteErr, setQuoteErr] = useState('');
  /** The server refused cash for this bag, with shipping and the cash fee counted in. */
  const [codRefused, setCodRefused] = useState(false);
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState('');
  /** The delivery details: 'form' to fill them in, 'done' to show them as a short block, 'wait' while the saved address loads. */
  const [details, setDetails] = useState('form');
  const [promoOpen, setPromoOpen] = useState(false);
  const [dateOpen, setDateOpen] = useState(false);
  const nameRef = useRef(null);
  const phoneRef = useRef(null);
  const pinRef = useRef(null);
  const addressRef = useRef(null);
  const cityRef = useRef(null);
  const stateRef = useRef(null);
  const detailsRef = useRef(null); // the heading over the delivery details
  const pressVan = useRef(null); // starts the van button; set by DepotOrderButton
  const pending = useRef(null); // the order waiting for the van to leave
  const ready = useRef(false); // live: the server has the order, so the next press only plays the van
  const unpaid = useRef(null); // live: { order, payment } created but not paid yet, paid on the next press
  const idemKey = useRef(newKey());
  const stateTouched = useRef(false);

  // Each time checkout opens: back to the form, filling any blanks from the saved WhatsApp details.
  const leadRef = useRef(lead);
  leadRef.current = lead;
  const formRef = useRef(form);
  formRef.current = form;
  const accountRef = useRef(account);
  accountRef.current = account;
  useEffect(() => {
    if (!open) return;
    setPlaced(null);
    setNotice('');
    setBusy('');
    ready.current = false;
    idemKey.current = newKey();
    const l = leadRef.current;
    if (l) setForm((f) => ({ ...f, name: f.name || l.name || '', phone: f.phone || l.phone || '' }));
    setPromoOpen(false);
    setDateOpen(false);
    setDetails(!detailsProblem(formRef.current, live) ? 'done' : live && accountRef.current ? 'wait' : 'form');
  }, [open, live]);

  // Fields to fill in: start at the first empty one.
  useEffect(() => {
    if (!open || details !== 'form') return;
    const t = setTimeout(() => [nameRef, phoneRef, addressRef, pinRef].find((r) => r.current && !r.current.value)?.current.focus(), 60);
    return () => clearTimeout(t);
  }, [open, details]);

  // Signed in: fill blanks from the account and its default saved address.
  useEffect(() => {
    if (!open || !live || !account) return;
    let gone = false;
    const known = (f) => ({ ...f, name: f.name || account.name || '', phone: f.phone || last10(account.phone) });
    setForm(known);
    savedAddresses().then((list) => {
      if (gone) return;
      const a = list.find((x) => x.isDefault) || list[0];
      const f = known(formRef.current);
      if (a && !f.address && !f.pin) {
        const filled = { ...f, name: f.name || a.name, phone: f.phone || last10(a.phone), address: [a.line1, a.line2].filter(Boolean).join(', '), city: a.city, state: a.state, pin: a.pincode };
        setForm(filled);
        setDetails(detailsProblem(filled, live) ? 'form' : 'done');
      } else {
        setDetails((d) => (d === 'wait' ? 'form' : d));
      }
    });
    return () => {
      gone = true;
    };
  }, [open, live, account]);

  // The server prices the bag (festive sale, look discount, shipping, COD fee). Re-priced when the bag or payment changes.
  const bagKey = JSON.stringify(bag.map((b) => [b.kind, b.sid, b.oid, b.oids, b.names]));
  useEffect(() => {
    if (!open || !live || !bag.length || placed) return;
    let gone = false;
    setQuoteErr('');
    quoteBag(bag, serverMethod(pay), promo)
      .then((q) => {
        if (gone) return;
        setQuote(q);
        setCodRefused(false);
      })
      .catch((e) => {
        if (gone) return;
        if (promo && e.code === 'invalid_promo') {
          // Say why under the box and price the bag without it.
          setPromoErr(e.message);
          setPromo('');
          return;
        }
        if (pay === 'cod' && e.status === 422 && onlineOk) {
          // Over the COD limit (or COD switched off): the server's message says why.
          toast(e.message);
          setPay('upi');
          return;
        }
        if (pay === 'cod' && e.status === 422) {
          // Too big for cash and nothing else to pay with yet: still show the real total, with any shipping.
          setCodRefused(true);
          quoteBag(bag, 'online', promo).then((q) => !gone && setQuote(q)).catch(() => !gone && setQuote(null));
          return;
        }
        setQuote(null);
        setQuoteErr(e.message);
      });
    return () => {
      gone = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, live, bagKey, pay, placed, promo]);

  // An unpaid order belongs to one bag and one way of paying. If either changes, let it go.
  const unpaidFor = useRef('');
  useEffect(() => {
    const sig = bagKey + pay + promo;
    if (unpaid.current && unpaidFor.current !== sig) {
      dropUnpaidOrder(unpaid.current.order.id);
      unpaid.current = null;
      idemKey.current = newKey();
      setNotice('');
    }
  }, [bagKey, pay, promo]);

  /** What the order costs on top of the items, in words. */
  const extras = quote ? [[quote.shippingPaise, 'shipping'], [quote.codFeePaise, 'cash on delivery fee']].filter(([paise]) => paise).map(([paise, what]) => `${rupees(paise)} ${what}`).join(' and ') : '';
  const bagTotal = bag.reduce((sum, b) => sum + b.total, 0);
  const total = quote ? Math.round(quote.totalPaise / 100) : bagTotal;
  // COD is offered only up to the store's limit. The online price decides, since a COD fee may be added on top.
  const codLimit = RULES.codLimitPaise ? RULES.codLimitPaise / 100 : Infinity;
  const overLimit = total > codLimit;
  const codOk = RULES.codEnabled && !codRefused && (pay === 'cod' && onlineOk ? true : !overLimit);
  const cannotPayText = RULES.codEnabled
    ? `Cash on delivery is available for orders up to ${inr(RULES.codLimitPaise / 100)}${codRefused && !overLimit ? ', charges included' : ''}, and online payment is coming soon. Message us on WhatsApp for bigger orders`
    : 'Online payment is coming soon. Message us on WhatsApp to order';
  /** Nothing can be chosen: the store has no online payment yet and this order is too big for cash. */
  const cannotPay = live && !onlineOk && !codOk;
  const methods = PAY_METHODS.filter(([v]) => v !== 'cod' || RULES.codEnabled);

  const digits = { phone: 10, pin: 6 };
  const set = (key) => (e) => {
    const v = digits[key] ? e.target.value.replace(/\D/g, '').slice(0, digits[key]) : e.target.value;
    setForm((f) => {
      const next = { ...f, [key]: v };
      if (key === 'state') stateTouched.current = true;
      if (key === 'pin' && (!stateTouched.current || !f.state)) next.state = stateForPin(v) || f.state;
      return next;
    });
  };
  const pinOk = /^[1-9]\d{5}$/.test(form.pin);

  function fail(msg, ref) {
    toast(msg);
    ref.current?.focus();
  }

  // Enter in a field and the button both land here.
  function submit(e) {
    e.preventDefault();
    pressVan.current?.();
  }

  function validate() {
    if (!bag.length) { toast('Your bag is empty'); return null; }
    const f = { ...form, name: form.name.trim(), phone: form.phone.trim(), pin: form.pin.trim(), address: form.address.trim(), city: form.city.trim(), state: form.state.trim() };
    const problem = detailsProblem(f, live);
    if (problem) {
      fail(problem[0], { name: nameRef, phone: phoneRef, pin: pinRef, address: addressRef, city: cityRef, state: stateRef }[problem[1]]);
      return null;
    }
    return f;
  }

  const estText = (pin) => {
    const e = estimate(pin);
    return `${e.min}–${e.max} days, by ${shortDate(e.to)}`;
  };

  // Runs when the button is pressed. Returning false keeps the van parked.
  function beforeOrder() {
    if (live) {
      if (ready.current) {
        ready.current = false;
        return true;
      }
      if (!busy) startLiveOrder();
      return false;
    }

    pending.current = null;
    const f = validate();
    if (!f) return false;
    pending.current = {
      id: newOrderId(),
      date: new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }),
      items: structuredClone(bag),
      total: bagTotal,
      paymentMethod: PAY_METHODS.find(([v]) => v === pay)[3],
      customer: { name: f.name, phone: f.phone, pincode: f.pin, address: f.address },
      status: 'Confirmed',
      needBy: f.needBy,
      estDelivery: estText(f.pin),
      payVal: pay,
      paid: null,
      onServer: false,
    };
    return true;
  }

  /** Live site: save the address, have the server create the order, take the payment, then let the van go. */
  async function startLiveOrder() {
    setNotice('');
    if (!account) { toast('Sign in to place your order'); return; }
    if (cannotPay) { toast(cannotPayText); return; }
    const f = validate();
    if (!f) return;
    if (quoteErr) { toast(quoteErr); return; }
    if (quote?.stockIssues?.length) { toast(`${quote.stockIssues.join(', ')} just sold out. Please remove it from your bag`); return; }

    const items = structuredClone(bag);
    const label = PAY_METHODS.find(([v]) => v === pay)[3];
    const customer = { name: f.name, phone: f.phone, pincode: f.pin, address: f.address, email: account.email };
    const done = (order, paid) => {
      pending.current = {
        id: order.number, serverId: order.id, items, total: Math.round(order.totalPaise / 100), paymentMethod: label,
        customer, status: order.status, needBy: f.needBy, estDelivery: estText(f.pin), payVal: pay, paid, onServer: true,
      };
      unpaid.current = null;
      setBusy('');
      ready.current = true;
      pressVan.current?.();
    };

    try {
      let step = unpaid.current;
      if (!step) {
        setBusy('Saving your order…');
        const id = await addressId(f);
        const note = f.needBy ? `Needed by ${new Date(f.needBy).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}` : undefined;
        const r = await createOrder({ bag, paymentMethod: serverMethod(pay), addressId: id, note, promoCode: promo }, idemKey.current);
        if (r.order.status === 'cancelled') {
          // Never show a finished order as placed. The next press makes a new one.
          idemKey.current = newKey();
          throw new CheckoutError('That order was cancelled. Your bag is still here. Press the button to order again', 'conflict', 409);
        }
        if (r.order.paymentMethod === 'cod') return done(r.order, null);
        if (!r.payment) {
          // Only the server's word counts: "paid" means Razorpay confirmed the money.
          if (r.order.paid) return done(r.order, 'paid');
          idemKey.current = newKey();
          throw new CheckoutError('We could not start the payment. You have not been charged. Please press the button again', 'payment_failed', 402);
        }
        step = { order: r.order, payment: r.payment };
        unpaid.current = step;
        unpaidFor.current = bagKey + pay + promo;
      }

      setBusy('Waiting for payment…');
      const res = await payOnline({ ...step, customer, method: pay === 'card' ? 'card' : 'upi' });
      if (!res) {
        setBusy('');
        setNotice(`Payment not completed. Your order ${step.order.number} is held for 30 minutes. Press the button to pay.`);
        return;
      }
      setBusy('Confirming your payment…');
      const v = await verifyPayment({ orderId: step.order.id, razorpayOrderId: res.razorpay_order_id, razorpayPaymentId: res.razorpay_payment_id, razorpaySignature: res.razorpay_signature });
      done(step.order, v.status === 'paid' ? 'paid' : 'processing');
    } catch (e) {
      setBusy('');
      setNotice(e.message);
      if (e.code === 'invalid_promo') { setPromoErr(e.message); setPromo(''); }
      if (['out_of_stock', 'invalid_promo', 'unprocessable', 'payment_failed', 'not_found', 'internal'].includes(e.code)) {
        // The order did not go through: start clean and re-price.
        unpaid.current = null;
        idemKey.current = newKey();
        quoteBag(bag, serverMethod(pay), e.code === 'invalid_promo' ? '' : promo).then(setQuote).catch(() => {});
      }
    }
  }

  // Runs when the van has left and the tick lands: only now is the bag cleared and the confirmation shown.
  function finishOrder() {
    const order = pending.current;
    if (!order) return;
    pending.current = null;
    placeOrder(order, { onServer: order.onServer });
    setPlaced(order);
    setForm(EMPTY_FORM);
    setQuote(null);
    setPromo('');
    setPromoDraft('');
    setPromoErr('');
    stateTouched.current = false;
    toast(`Order ${order.id} placed`);
  }

  const needsSignIn = live && !account;
  const label = busy || (pay === 'cod' ? `Place order · ${inr(total)}` : `Pay ${inr(total)}`);

  return (
    <div className="modal checkout-modal" id="checkoutModal" hidden={!open} role="dialog" aria-modal="true" aria-labelledby="checkoutModalTitle">
      <div className="modal-box checkout-box">
        <div className="modal-head">
          <h3 id="checkoutModalTitle">Checkout</h3>
          <button className="ibtn modal-close" type="button" aria-label="Close checkout" onClick={closeOverlay}>
            <CloseIcon />
          </button>
        </div>
        <div className="checkout-body" id="checkoutBody">
          {!placed && <OrderRow bag={bag} quote={live ? quote : null} total={total} />}
          {!placed && needsSignIn && open && <SignInStep phone={form.phone || lead?.phone} />}
          <form id="checkoutForm" className="checkout-form" onSubmit={submit} noValidate hidden={!!placed}>
            {!needsSignIn && (
              <>
                <section className="co-part">
                  <div className="co-part-head">
                    <h4 ref={detailsRef} tabIndex={-1}>Deliver to</h4>
                    {details === 'done' && (
                      <button type="button" className="co-link" disabled={!!busy} onClick={() => { setDetails('form'); detailsRef.current?.focus(); }}>
                        Change
                      </button>
                    )}
                  </div>
                  {details === 'wait' && <p className="co-address" role="status">Getting your saved address…</p>}
                  {details === 'done' && (
                    <address className="co-address">
                      <b>{form.name}</b>
                      <span>{[form.address, form.city, form.state, form.pin].filter(Boolean).join(', ')}</span>
                      <span>{form.phone}</span>
                    </address>
                  )}
                  {details === 'form' && (
                    <div className="form-grid">
                      <div className="form-group">
                        <label htmlFor="shipName">Full name</label>
                        <input ref={nameRef} type="text" id="shipName" autoComplete="name" required value={form.name} onChange={set('name')} />
                      </div>
                      <div className="form-group">
                        <label htmlFor="shipPhone">WhatsApp number</label>
                        <input ref={phoneRef} type="tel" id="shipPhone" inputMode="numeric" maxLength={10} autoComplete="tel-national" required placeholder="10 digits" value={form.phone} onChange={set('phone')} />
                      </div>
                      <div className="form-group full">
                        <label htmlFor="shipAddress">Address</label>
                        <textarea ref={addressRef} id="shipAddress" required rows="2" autoComplete="street-address" placeholder={live ? 'House or flat, street, locality' : 'House or flat, street, locality, city'} value={form.address} onChange={set('address')} />
                      </div>
                      <div className="form-group">
                        <label htmlFor="shipPin">PIN code</label>
                        <input ref={pinRef} type="text" id="shipPin" inputMode="numeric" maxLength={6} autoComplete="postal-code" required value={form.pin} onChange={set('pin')} />
                      </div>
                      {live && (
                        <>
                          <div className="form-group">
                            <label htmlFor="shipCity">Town or city</label>
                            <input ref={cityRef} type="text" id="shipCity" autoComplete="address-level2" required value={form.city} onChange={set('city')} />
                          </div>
                          <div className="form-group full">
                            <label htmlFor="shipState">State</label>
                            <select ref={stateRef} id="shipState" autoComplete="address-level1" required value={form.state} onChange={set('state')}>
                              <option value="">Choose</option>
                              {STATES.map((s) => (
                                <option key={s} value={s}>
                                  {s}
                                </option>
                              ))}
                            </select>
                          </div>
                        </>
                      )}
                    </div>
                  )}
                  <p id="pinFeedback" className="co-pin" hidden={!pinOk}>
                    {pinOk && `Delivery by ${shortDate(estimate(form.pin).to)}`}
                  </p>
                </section>
                <section className="co-part">
                  <h4>Payment</h4>
                  <div className="payment-methods">
                    {methods.filter(([value]) => onlineOk || value === 'cod').map(([value, title, desc]) => {
                      const off = value === 'cod' && !codOk;
                      return (
                        <label key={value} className={`payment-opt${pay === value ? ' active' : ''}${off ? ' off' : ''}`} aria-disabled={off || undefined}>
                          <input type="radio" name="payMethod" value={value} checked={pay === value} disabled={off || !!busy} onChange={() => setPay(value)} />
                          <span className="pay-words">
                            <span className="pay-title">{title}</span>
                            <span className="pay-desc">{off ? `For orders up to ${inr(codLimit)}` : value === 'cod' && quote?.codFeePaise > 0 ? `${desc}, with a ${rupees(quote.codFeePaise)} fee` : desc}</span>
                          </span>
                        </label>
                      );
                    })}
                  </div>
                  {!onlineOk && <p className="co-soon">UPI and cards are coming soon.</p>}
                </section>
                <section className="co-part co-more">
                  {live &&
                    (promo && quote?.promoCode ? (
                      <p>
                        Code <b>{quote.promoCode}</b> applied.{' '}
                        <button type="button" className="co-link" onClick={() => { setPromo(''); setPromoDraft(''); }}>
                          Remove
                        </button>
                      </p>
                    ) : promoOpen || promoDraft || promoErr ? (
                      <div>
                        <label htmlFor="shipPromo">Promo code</label>
                        <div className="co-promo-row form-group">
                          <input
                            id="shipPromo"
                            type="text"
                            autoFocus
                            autoComplete="off"
                            autoCapitalize="characters"
                            maxLength={24}
                            value={promoDraft}
                            aria-invalid={!!promoErr}
                            aria-describedby={promoErr ? 'promoErr' : undefined}
                            onChange={(e) => { setPromoDraft(e.target.value.toUpperCase()); setPromoErr(''); }}
                            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); setPromoErr(''); setPromo(promoDraft.trim()); } }}
                          />
                          <button type="button" className="btn ghost" disabled={!promoDraft.trim() || !!busy} onClick={() => { setPromoErr(''); setPromo(promoDraft.trim()); }}>
                            Apply
                          </button>
                        </div>
                        {promoErr && <small id="promoErr" className="co-promo-err" role="alert">{promoErr}</small>}
                      </div>
                    ) : (
                      <button type="button" className="co-link" onClick={() => setPromoOpen(true)}>
                        Have a promo code?
                      </button>
                    ))}
                  {dateOpen || form.needBy ? (
                    <div className="form-group">
                      <label htmlFor="shipBy">Need it by</label>
                      <input type="date" id="shipBy" value={form.needBy} onChange={set('needBy')} />
                    </div>
                  ) : (
                    <button type="button" className="co-link" onClick={() => setDateOpen(true)}>
                      Need it by a date?
                    </button>
                  )}
                </section>
                {live && quote && <PriceChanges quote={quote} />}
              </>
            )}
            {!needsSignIn && (
              <div className="checkout-actions">
                {(cannotPay || quoteErr) && (
                  <p className="co-alert" role="alert">
                    {cannotPay ? `${cannotPayText}.` : quoteErr}
                  </p>
                )}
                {notice && (
                  <p className="co-alert" role="alert">
                    {notice}
                  </p>
                )}
                <DepotOrderButton
                  key={String(open)}
                  submit
                  pressRef={pressVan}
                  label={label}
                  doneLabel="Order placed"
                  doneMessage="Order placed. You can follow it under My orders."
                  onBeforeOrder={beforeOrder}
                  onDone={finishOrder}
                />
                <p className="co-fine" aria-live="polite">
                  {live && !quote ? '' : extras ? `Includes ${extras}. All taxes included. ` : 'Free shipping, all taxes included. '}
                  {pay === 'cod' ? '' : live ? 'You pay securely through Razorpay.' : 'We message you to complete the payment.'}
                </p>
              </div>
            )}
          </form>
          {placed && <Confirmation order={placed} onViewOrders={() => { setOverlay('account'); setTimeout(() => window.dispatchEvent(new CustomEvent('sd-account-view', { detail: 'orders' })), 80); }} />}
        </div>
      </div>
    </div>
  );
}

import { useEffect, useRef, useState } from 'react';
import { ORN, RULES, saree, sareeSrc, ornSrc } from '../../data/catalog';
import { useShop } from '../../context/ShopContext';
import { inr } from '../../lib/format';
import { CloseIcon } from '../icons';
import { DepotOrderButton } from './DepotOrderButton';
import { Journey } from './Journey';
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

const thumb = { objectFit: 'cover', border: '1px solid var(--line)', borderRadius: 2 };
const row = { display: 'flex', justifyContent: 'space-between', padding: '4px 0', fontSize: 14 };
const rupees = (paise) => inr(Math.round(paise / 100));
const last10 = (phone) => (phone || '').replace(/\D/g, '').slice(-10);

/** Bag lines with the server's prices when there is a quote, otherwise the prices the bag was built with. */
function Summary({ bag, quote }) {
  const lines = quote ? lineTotals(quote) : [];
  const price = (b, i) => (quote && lines[i] != null ? rupees(lines[i]) : inr(b.total));
  const subtotal = bag.reduce((total, b) => total + b.total, 0);
  return (
    <div className="checkout-summary" id="checkoutSummary">
      <h4 style={{ marginTop: 0, marginBottom: 12, fontSize: 17 }}>
        Order summary ({bag.length} {bag.length === 1 ? 'item' : 'items'})
      </h4>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 140, overflowY: 'auto', marginBottom: 14, paddingRight: 4 }}>
        {bag.map((b, i) =>
          b.kind === 'orn' ? (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13 }}>
              <img src={ornSrc(b.oid)} alt="" style={{ ...thumb, width: 34, height: 24 }} />
              <span style={{ flex: 1 }}>{ORN[b.oid]?.name}</span>
              <b style={{ fontVariantNumeric: 'tabular-nums' }}>{price(b, i)}</b>
            </div>
          ) : (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13 }}>
              <img src={sareeSrc(b.sid)} alt="" style={{ ...thumb, width: 34, height: 42 }} />
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 600 }}>{saree(b.sid)?.name}</div>
                <small style={{ color: 'var(--muted)' }}>{b.names?.length ? b.names.join(' · ') : 'Saree only'}</small>
              </div>
              <b style={{ fontVariantNumeric: 'tabular-nums' }}>{price(b, i)}</b>
            </div>
          )
        )}
      </div>
      {quote ? (
        <>
          <div className="row" style={row}>
            <span>Items</span>
            <span>{rupees(quote.subtotalPaise)}</span>
          </div>
          {quote.bundleDiscountPaise > 0 && (
            <div className="row" style={row}>
              <span>Look discount</span>
              <span>−{rupees(quote.bundleDiscountPaise)}</span>
            </div>
          )}
          {quote.promoDiscountPaise > 0 && (
            <div className="row" style={row}>
              <span>Code {quote.promoCode}</span>
              <span>−{rupees(quote.promoDiscountPaise)}</span>
            </div>
          )}
          <div className="row" style={{ ...row, ...(quote.shippingPaise ? {} : { color: 'var(--good,#2f6b4b)', fontWeight: 600 }) }}>
            <span>Shipping across India</span>
            <span>{quote.shippingPaise ? rupees(quote.shippingPaise) : 'FREE'}</span>
          </div>
          {quote.codFeePaise > 0 && (
            <div className="row" style={row}>
              <span>Cash on delivery fee</span>
              <span>{rupees(quote.codFeePaise)}</span>
            </div>
          )}
        </>
      ) : (
        <>
          <div className="row" style={row}>
            <span>Subtotal</span>
            <span>{inr(subtotal)}</span>
          </div>
          <div className="row" style={{ ...row, color: 'var(--good,#2f6b4b)', fontWeight: 600 }}>
            <span>Shipping across India</span>
            <span>FREE</span>
          </div>
        </>
      )}
      <div className="row total" style={{ display: 'flex', justifyContent: 'space-between', paddingTop: 10, borderTop: '1px dashed var(--line)', marginTop: 8, fontSize: 18, fontWeight: 700 }}>
        <span>
          Total <small style={{ fontWeight: 400, fontSize: 12, color: 'var(--muted)' }}>incl. all taxes</small>
        </span>
        <span>{quote ? rupees(quote.totalPaise) : inr(subtotal)}</span>
      </div>
      {quote?.savingsPaise > 0 && <p className="co-save">You save {rupees(quote.savingsPaise)} on this order</p>}
    </div>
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
    <div className="checkout-step co-signin acct">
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
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState('');
  const nameRef = useRef(null);
  const phoneRef = useRef(null);
  const pinRef = useRef(null);
  const addressRef = useRef(null);
  const cityRef = useRef(null);
  const stateRef = useRef(null);
  const pressVan = useRef(null); // starts the van button; set by DepotOrderButton
  const pending = useRef(null); // the order waiting for the van to leave
  const ready = useRef(false); // live: the server has the order, so the next press only plays the van
  const unpaid = useRef(null); // live: { order, payment } created but not paid yet, paid on the next press
  const idemKey = useRef(newKey());
  const stateTouched = useRef(false);

  // Each time checkout opens: back to the form, filling any blanks from the saved WhatsApp details.
  const leadRef = useRef(lead);
  leadRef.current = lead;
  useEffect(() => {
    if (!open) return;
    setPlaced(null);
    setNotice('');
    setBusy('');
    ready.current = false;
    idemKey.current = newKey();
    const l = leadRef.current;
    if (l) setForm((f) => ({ ...f, name: f.name || l.name || '', phone: f.phone || l.phone || '' }));
    const t = setTimeout(() => [nameRef, phoneRef, pinRef, addressRef].find((r) => r.current && !r.current.value)?.current.focus(), 60);
    return () => clearTimeout(t);
  }, [open]);

  // Signed in: fill blanks from the account and its default saved address.
  useEffect(() => {
    if (!open || !live || !account) return;
    let gone = false;
    setForm((f) => ({ ...f, name: f.name || account.name || '', phone: f.phone || last10(account.phone) }));
    savedAddresses().then((list) => {
      const a = list.find((x) => x.isDefault) || list[0];
      if (gone || !a) return;
      setForm((f) =>
        f.address || f.pin
          ? f
          : { ...f, name: f.name || a.name, phone: f.phone || last10(a.phone), address: [a.line1, a.line2].filter(Boolean).join(', '), city: a.city, state: a.state, pin: a.pincode }
      );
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
      .then((q) => !gone && setQuote(q))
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

  const cannotPayText = RULES.codEnabled
    ? `Cash on delivery is available for orders up to ${inr(RULES.codLimitPaise / 100)}, and online payment is coming soon. Message us on WhatsApp for bigger orders`
    : 'Online payment is coming soon. Message us on WhatsApp to order';
  const bagTotal = bag.reduce((sum, b) => sum + b.total, 0);
  const total = quote ? Math.round(quote.totalPaise / 100) : bagTotal;
  // COD is offered only up to the store's limit. The online price decides, since a COD fee may be added on top.
  const codLimit = RULES.codLimitPaise ? RULES.codLimitPaise / 100 : Infinity;
  const overLimit = total > codLimit;
  const codOk = RULES.codEnabled && (pay === 'cod' && onlineOk ? true : !overLimit);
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
    if (!f.name) { fail('Please enter your full name', nameRef); return null; }
    if (!/^[6-9]\d{9}$/.test(f.phone)) { fail('Enter the 10-digit number you use on WhatsApp', phoneRef); return null; }
    if (!/^[1-9][0-9]{5}$/.test(f.pin)) { fail('Please enter a valid 6-digit India PIN code', pinRef); return null; }
    if (!f.address) { fail('Please enter your delivery address', addressRef); return null; }
    if (live && !f.city) { fail('Please enter your town or city', cityRef); return null; }
    if (live && !f.state) { fail('Please choose your state', stateRef); return null; }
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
        <div id="coJourney">
          <Journey at={3} />
        </div>
        <div className="checkout-body" id="checkoutBody">
          {!placed && needsSignIn && open && <SignInStep phone={form.phone || lead?.phone} />}
          <form id="checkoutForm" className="checkout-form" onSubmit={submit} noValidate hidden={!!placed}>
            {!needsSignIn && (
              <>
                <p className="co-lede">In stock and ready to ship. Orders leave our store within {RULES.delivery.dispatchDays} working {RULES.delivery.dispatchDays === 1 ? 'day' : 'days'}.</p>
                <div className="checkout-step">
                  <h4>Your details</h4>
                  <div className="form-grid">
                    <div className="form-group full">
                      <label htmlFor="shipName">Full name</label>
                      <input ref={nameRef} type="text" id="shipName" autoComplete="name" required value={form.name} onChange={set('name')} />
                    </div>
                    <div className="form-group">
                      <label htmlFor="shipPhone">WhatsApp number</label>
                      <input ref={phoneRef} type="tel" id="shipPhone" inputMode="numeric" maxLength={10} autoComplete="tel-national" required placeholder="10-digit mobile" value={form.phone} onChange={set('phone')} />
                    </div>
                    <div className="form-group">
                      <label htmlFor="shipPin">PIN code</label>
                      <input ref={pinRef} type="text" id="shipPin" inputMode="numeric" maxLength={6} autoComplete="postal-code" required value={form.pin} onChange={set('pin')} />
                      <small id="pinFeedback" className="co-pin" hidden={!pinOk}>
                        {pinOk && `✓ Delivery by ${shortDate(estimate(form.pin).to)}`}
                      </small>
                    </div>
                    <div className="form-group full">
                      <label htmlFor="shipAddress">Delivery address</label>
                      <textarea ref={addressRef} id="shipAddress" required rows="2" autoComplete="street-address" placeholder={live ? 'House or flat, street, locality' : 'House or flat, street, locality, city'} value={form.address} onChange={set('address')} />
                    </div>
                    {live && (
                      <>
                        <div className="form-group">
                          <label htmlFor="shipCity">Town or city</label>
                          <input ref={cityRef} type="text" id="shipCity" autoComplete="address-level2" required value={form.city} onChange={set('city')} />
                        </div>
                        <div className="form-group">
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
                    <div className="form-group full">
                      <label htmlFor="shipBy">
                        Need it by <span className="co-opt">optional</span>
                      </label>
                      <input type="date" id="shipBy" value={form.needBy} onChange={set('needBy')} />
                    </div>
                  </div>
                </div>
                <div className="checkout-step">
                  <h4>How you&apos;d like to pay</h4>
                  <div className="payment-methods">
                    {methods.map(([value, title, desc]) => {
                      const soon = value !== 'cod' && !onlineOk;
                      const off = soon || (value === 'cod' && !codOk);
                      return (
                        <label key={value} className={`payment-opt${pay === value ? ' active' : ''}${off ? ' off' : ''}`} aria-disabled={off || undefined}>
                          <input type="radio" name="payMethod" value={value} checked={pay === value} disabled={off || !!busy} onChange={() => setPay(value)} />
                          <span className="pay-words">
                            <span className="pay-title">{title}</span>
                            <span className="pay-desc">{soon ? 'Coming soon' : off ? `For orders up to ${inr(codLimit)}` : desc}</span>
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              </>
            )}
            {live && !needsSignIn && (
              <div className="checkout-step co-promo">
                {promo && quote?.promoCode ? (
                  <p>
                    Code <b>{quote.promoCode}</b> applied.{' '}
                    <button type="button" className="link-btn" onClick={() => { setPromo(''); setPromoDraft(''); }}>
                      Remove
                    </button>
                  </p>
                ) : (
                  <>
                    <label htmlFor="shipPromo">
                      Promo code <span className="co-opt">optional</span>
                    </label>
                    <div className="co-promo-row form-group">
                      <input
                        id="shipPromo"
                        type="text"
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
                  </>
                )}
              </div>
            )}
            <Summary bag={bag} quote={live ? quote : null} />
            {cannotPay && !needsSignIn && (
              <p className="co-alert" role="alert">
                {cannotPayText}.
              </p>
            )}
            {quoteErr && !cannotPay && (
              <p className="co-alert" role="alert">
                {quoteErr}
              </p>
            )}
            {!needsSignIn && (
              <div className="checkout-actions">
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
                  {pay === 'cod' ? 'Pay in cash when your parcel arrives.' : live ? 'You pay securely through Razorpay.' : 'We message you to complete the payment.'}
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

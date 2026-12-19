import { useEffect, useRef, useState } from 'react';
import { ORN, RULES, saree, sareeSrc, ornSrc } from '../../data/catalog';
import { useShop } from '../../context/ShopContext';
import { inr } from '../../lib/format';
import { CloseIcon } from '../icons';
import { DepotOrderButton } from './DepotOrderButton';
import { Journey } from './Journey';
import { waLink } from '../../data/site';
import { estimate, shortDate } from '../../lib/delivery';

const newOrderId = () => 'SD-2026-' + Math.floor(1000 + Math.random() * 9000);

/** [value, title, description, label on the order] */
const PAY_METHODS = [
  ['upi', 'UPI', 'Google Pay, PhonePe, Paytm', 'UPI'],
  ['card', 'Credit or debit card', 'Visa, Mastercard, RuPay', 'Credit or debit card'],
  ['cod', 'Cash on delivery', 'Pay when your parcel arrives', 'Cash on delivery'],
];

const EMPTY_FORM = { name: '', phone: '', pin: '', address: '', needBy: '' };

const thumb = { objectFit: 'cover', border: '1px solid var(--line)', borderRadius: 2 };

function Summary({ bag }) {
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
              <b style={{ fontVariantNumeric: 'tabular-nums' }}>{inr(b.total)}</b>
            </div>
          ) : (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13 }}>
              <img src={sareeSrc(b.sid)} alt="" style={{ ...thumb, width: 34, height: 42 }} />
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 600 }}>{saree(b.sid)?.name}</div>
                <small style={{ color: 'var(--muted)' }}>{b.names?.length ? b.names.join(' · ') : 'Saree only'}</small>
              </div>
              <b style={{ fontVariantNumeric: 'tabular-nums' }}>{inr(b.total)}</b>
            </div>
          )
        )}
      </div>
      <div className="row" style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0', fontSize: 14 }}>
        <span>Subtotal</span>
        <span>{inr(subtotal)}</span>
      </div>
      <div className="row" style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0', fontSize: 14, color: 'var(--good,#2f6b4b)', fontWeight: 600 }}>
        <span>Shipping across India</span>
        <span>FREE</span>
      </div>
      <div className="row total" style={{ display: 'flex', justifyContent: 'space-between', paddingTop: 10, borderTop: '1px dashed var(--line)', marginTop: 8, fontSize: 18, fontWeight: 700 }}>
        <span>
          Total <small style={{ fontWeight: 400, fontSize: 12, color: 'var(--muted)' }}>incl. all taxes</small>
        </span>
        <span>{inr(subtotal)}</span>
      </div>
    </div>
  );
}

function Confirmation({ order, onViewOrders }) {
  const { id, items, total, customer, payVal, paymentMethod } = order;
  // Same rules as the product page's delivery box (Store settings), so the promise matches.
  const est = estimate(customer.pincode);
  const dispatch = (RULES.delivery || { dispatchDays: 2 }).dispatchDays;
  const lines = items
    .map((b) =>
      b.kind === 'orn'
        ? `• ${ORN[b.oid]?.name || 'Accessory'} (${inr(b.total)})`
        : `• ${saree(b.sid)?.name || 'Saree'}${b.names?.length ? ' + ' + b.names.join(', ') : ''} (${inr(b.total)})`
    )
    .join('\n');
  const waText = `Hi Sopanam Drapes, I just placed order ${id}.\n${lines}\nTotal: ${inr(total)}\nPayment: ${paymentMethod}\nName: ${customer.name}, PIN ${customer.pincode}`;

  return (
    <div className="order-confirmed" id="orderConfirmed">
      <div className="checkmark-circle">✓</div>
      <h2>Order placed</h2>
      <p className="lead-confirm">
        Thank you, {customer.name.split(' ')[0]}. {payVal === 'cod' ? 'Your order is confirmed' : 'Payment received and your order is confirmed'}. Updates
        will come to +91 {customer.phone} on WhatsApp.
      </p>
      <div className="order-ref-pill">{id}</div>
      <ol className="co-next">
        <li>
          <b>Today</b>
          <span>Your pieces are checked and packed.</span>
        </li>
        <li>
          <b>{dispatch <= 1 ? 'Within 24 hours' : `Within ${dispatch} working days`}</b>
          <span>Your parcel leaves our store and we send the tracking link.</span>
        </li>
        <li>
          <b>Delivery</b>
          <span>At your door by {shortDate(est.to)} ({est.min}–{est.max} working days){payVal === 'cod' ? ', pay in cash on arrival' : ''}.</span>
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
          Get updates on WhatsApp
        </a>
        <button className="btn ghost" type="button" onClick={onViewOrders}>
          View my orders
        </button>
      </div>
    </div>
  );
}

export function CheckoutModal() {
  const { overlay, setOverlay, closeOverlay, bag, lead, toast, placeOrder } = useShop();
  const open = overlay === 'checkout';
  const [form, setForm] = useState(EMPTY_FORM);
  const [pay, setPay] = useState('upi');
  const [placed, setPlaced] = useState(null);
  const nameRef = useRef(null);
  const phoneRef = useRef(null);
  const pinRef = useRef(null);
  const addressRef = useRef(null);
  const pressVan = useRef(null); // starts the van button; set by DepotOrderButton
  const pending = useRef(null); // the validated order waiting for the van to leave

  // Each time checkout opens: back to the form, filling any blanks from the saved WhatsApp details.
  const leadRef = useRef(lead);
  leadRef.current = lead;
  useEffect(() => {
    if (!open) return;
    setPlaced(null);
    const l = leadRef.current;
    if (l) setForm((f) => ({ ...f, name: f.name || l.name || '', phone: f.phone || l.phone || '' }));
    const t = setTimeout(() => [nameRef, phoneRef, pinRef, addressRef].find((r) => r.current && !r.current.value)?.current.focus(), 60);
    return () => clearTimeout(t);
  }, [open]);

  const total = bag.reduce((sum, b) => sum + b.total, 0);
  const digits = { phone: 10, pin: 6 };
  const set = (key) => (e) => {
    const v = digits[key] ? e.target.value.replace(/\D/g, '').slice(0, digits[key]) : e.target.value;
    setForm((f) => ({ ...f, [key]: v }));
  };
  const pinOk = /^[1-9]\d{5}$/.test(form.pin);

  function fail(msg, ref) {
    toast(msg);
    ref.current?.focus();
  }

  // Enter in a field and the button both land here; the van starts only if the form passes (beforeOrder).
  function submit(e) {
    e.preventDefault();
    pressVan.current?.();
  }

  // Runs when the button is pressed. Returning false keeps the van parked and shows what to fix.
  function beforeOrder() {
    pending.current = null;
    if (!bag.length) { toast('Your bag is empty'); return false; }
    const name = form.name.trim();
    const phone = form.phone.trim();
    const pin = form.pin.trim();
    const address = form.address.trim();
    if (!name) { fail('Please enter your full name', nameRef); return false; }
    if (!/^[6-9]\d{9}$/.test(phone)) { fail('Enter the 10-digit number you use on WhatsApp', phoneRef); return false; }
    if (!/^[1-9][0-9]{5}$/.test(pin)) { fail('Please enter a valid 6-digit India PIN code', pinRef); return false; }
    if (!address) { fail('Please enter your delivery address', addressRef); return false; }

    const paymentMethod = PAY_METHODS.find(([v]) => v === pay)[3];
    const order = {
      id: newOrderId(),
      date: new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }),
      items: structuredClone(bag),
      total,
      paymentMethod,
      customer: { name, phone, pincode: pin, address },
      status: 'Confirmed',
      needBy: form.needBy,
      estDelivery: (() => { const e = estimate(form.pin); return `${e.min}–${e.max} days, by ${shortDate(e.to)}`; })(),
    };
    pending.current = order;
    return true;
  }

  // Runs when the van has left and the tick lands: only now is the order placed and the bag cleared.
  function finishOrder() {
    const order = pending.current;
    if (!order) return;
    pending.current = null;
    placeOrder(order);
    setPlaced({ ...order, payVal: pay });
    setForm(EMPTY_FORM);
    toast(`Order ${order.id} placed`);
  }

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
          <form id="checkoutForm" className="checkout-form" onSubmit={submit} noValidate hidden={!!placed}>
            <p className="co-lede">In stock and ready to ship. Orders placed today leave our store within 24 hours.</p>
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
                  <textarea ref={addressRef} id="shipAddress" required rows="2" autoComplete="street-address" placeholder="House or flat, street, locality, city" value={form.address} onChange={set('address')} />
                </div>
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
                {PAY_METHODS.map(([value, title, desc]) => (
                  <label key={value} className={`payment-opt${pay === value ? ' active' : ''}`}>
                    <input type="radio" name="payMethod" value={value} checked={pay === value} onChange={() => setPay(value)} />
                    <span className="pay-title">{title}</span>
                    <span className="pay-desc">{desc}</span>
                  </label>
                ))}
              </div>
            </div>
            <Summary bag={bag} />
            <div className="checkout-actions">
              <DepotOrderButton
                key={String(open)}
                submit
                pressRef={pressVan}
                label={pay === 'cod' ? `Place order · ${inr(total)}` : `Pay ${inr(total)}`}
                doneLabel="Order placed"
                doneMessage="Order placed. Updates will be sent to your WhatsApp number."
                onBeforeOrder={beforeOrder}
                onDone={finishOrder}
              />
              <p className="co-fine">Order updates are sent to your WhatsApp number.</p>
            </div>
          </form>
          {placed && <Confirmation order={placed} onViewOrders={() => setOverlay('account')} />}
        </div>
      </div>
    </div>
  );
}

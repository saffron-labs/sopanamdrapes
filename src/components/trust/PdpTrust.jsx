import { useEffect, useState } from 'react';
import { RULES } from '../../data/catalog';
import { SITE, waLink } from '../../data/site';
import { inr } from '../../lib/format';
import { estimate, savePin, savedPin, shortDate, validPin } from '../../lib/delivery';
import { RatingBadge, ratingOf } from './Rating';

/** Under the title: the rating badge and a link down to the reviews. Nothing at all while a product has no rating. */
export function RatingLine({ id }) {
  const r = ratingOf(id);
  if (!r) return null;
  return (
    <a className="sdr-line" href="#reviews" onClick={(e) => { e.preventDefault(); document.getElementById('reviews')?.scrollIntoView({ behavior: 'smooth' }); }}>
      <RatingBadge id={id} withCount={false} />
      <span>{r.count} {r.count === 1 ? 'rating' : 'ratings'} from verified buyers</span>
    </a>
  );
}

const Truck = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 7h11v9H3zM14 10h4l3 3v3h-7" /><circle cx="7" cy="17.5" r="1.6" /><circle cx="17.5" cy="17.5" r="1.6" />
  </svg>
);
const Pin = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
    <path d="M12 21s-7-6.2-7-11.5A7 7 0 0119 9.5C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" />
  </svg>
);
const Store = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 10v10h16V10M3 10l2-6h14l2 6zM9 20v-5h6v5" />
  </svg>
);

/** Flipkart-style delivery box: pincode, a "Delivery by" date from the store's own delivery times, and who sells it. */
export function DeliveryBox() {
  const [pin, setPin] = useState(savedPin);
  const [draft, setDraft] = useState(pin);
  const [editing, setEditing] = useState(!pin);
  const [err, setErr] = useState('');
  useEffect(() => { if (pin) savePin(pin); }, [pin]);

  const e = estimate(pin);
  const check = (ev) => {
    ev.preventDefault();
    if (!validPin(draft)) return setErr('Enter a 6-digit pincode');
    setErr('');
    setPin(draft);
    setEditing(false);
  };

  return (
    <div className="dl-box" role="group" aria-label="Delivery details">
      <div className="dl-row dl-pin">
        <Pin />
        {editing ? (
          <form onSubmit={check} className="dl-form">
            <label className="sr-only" htmlFor="dl-pin">Delivery pincode</label>
            <input id="dl-pin" inputMode="numeric" maxLength={6} autoComplete="postal-code" placeholder="Enter delivery pincode" value={draft}
              onChange={(ev) => { setDraft(ev.target.value.replace(/\D/g, '')); setErr(''); }} aria-invalid={!!err} aria-describedby={err ? 'dl-err' : undefined} />
            <button type="submit">Check</button>
          </form>
        ) : (
          <>
            <span>Deliver to <b>{pin}</b>{e.region === 'Kerala' ? ', Kerala' : ''}</span>
            <button type="button" className="dl-change" onClick={() => setEditing(true)}>Change</button>
          </>
        )}
      </div>
      {err && <p className="dl-err" id="dl-err" role="alert">{err}</p>}
      <div className="dl-row">
        <Truck />
        <span aria-live="polite">
          {pin ? (
            <><b>Delivery by {shortDate(e.to)}</b><small>Usually {shortDate(e.from)} to {shortDate(e.to)}. Insured, with a tracking number in your account</small></>
          ) : (
            <><b>Delivered in {e.min}–{e.max} days</b><small>Enter your pincode for a delivery date. Kerala orders arrive sooner</small></>
          )}
        </span>
      </div>
      <div className="dl-row">
        <Store />
        <span><b>Sold by Sopanam Drapes</b><small>{SITE.contact.address || 'Fort Kochi, Kerala'}</small></span>
      </div>
    </div>
  );
}

const PillIcon = ({ name }) => {
  const c = { width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true };
  if (name === 'return') return <svg {...c}><path d="M4 9h11a5 5 0 010 10H9" /><path d="M8 5L4 9l4 4" /></svg>;
  if (name === 'cod') return <svg {...c}><rect x="3" y="6" width="18" height="12" rx="2" /><circle cx="12" cy="12" r="2.5" /><path d="M6 9v.01M18 15v.01" /></svg>;
  if (name === 'secure') return <svg {...c}><path d="M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6z" /><path d="M9 12l2 2 4-4" /></svg>;
  return <svg {...c}><path d="M20 12a8 8 0 01-11.6 7.1L4 20l1-4.2A8 8 0 1120 12z" /></svg>;
};

/** Three or four promises in a row, each true to the store's settings. A promise that is switched off is not shown. */
export function TrustPills() {
  const pills = [];
  if (RULES.returnWindowDays > 0) pills.push({ key: 'return', title: `${RULES.returnWindowDays}-Day Return`, sub: 'Unworn, tags on', href: '/returns.html' });
  if (RULES.codEnabled) pills.push({ key: 'cod', title: 'Cash on Delivery', sub: RULES.codLimitPaise ? `On orders up to ${inr(RULES.codLimitPaise / 100)}` : 'Available', href: '/shipping.html' });
  if (RULES.onlinePayments) pills.push({ key: 'secure', title: 'Secure payments', sub: 'UPI and cards', href: '/privacy.html' });
  const wa = waLink('Hello Sopanam Drapes, I have a question about a saree');
  pills.push({ key: 'help', title: 'WhatsApp help', sub: SITE.contact.hours ? SITE.contact.hours.replace(/\s*IST$/, '') : 'Talk to our store', href: wa || undefined, ext: true });
  return (
    <ul className="tp-row" aria-label="Our promises">
      {pills.map((p) => (
        <li key={p.key}>
          <a href={p.href} {...(p.ext ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
            <span className="tp-ic"><PillIcon name={p.key} /></span>
            <b>{p.title}</b>
            <small>{p.sub}</small>
          </a>
        </li>
      ))}
    </ul>
  );
}

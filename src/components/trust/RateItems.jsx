import { useEffect, useState } from 'react';
import { ornSrc, sareeSrc } from '../../data/catalog';
import { fetchMyReviews, sendReview } from '../../lib/reviews';

const STATUS = { pending: 'Thanks! Your review is with our store and appears once it is checked', approved: 'Published on the product page', rejected: 'Not published' };

let mine;
/** One fetch per panel open is enough; a saved review refreshes it. */
const loadMine = (fresh = false) => {
  if (fresh || !mine) mine = fetchMyReviews().catch((e) => { mine = undefined; throw e; });
  return mine;
};

function StarPicker({ value, onPick, name }) {
  return (
    <div className="rate-stars" role="radiogroup" aria-label={`Your rating for ${name}`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={`${n} ${n === 1 ? 'star' : 'stars'}`}
          className={n <= value ? 'on' : ''} onClick={() => onPick(n)}>★</button>
      ))}
    </div>
  );
}

function RateOne({ item, onSaved }) {
  const prev = item.review;
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState(prev?.rating || 0);
  const [title, setTitle] = useState(prev?.title || '');
  const [body, setBody] = useState(prev?.body || '');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const img = item.kind === 'saree' ? sareeSrc(item.productId) : ornSrc(item.productId);

  const save = async (e) => {
    e.preventDefault();
    if (!rating) return setErr('Tap a star to rate');
    setBusy(true);
    setErr('');
    try {
      await sendReview({ productId: item.productId, rating, title, body });
      setOpen(false);
      onSaved();
    } catch (x) {
      setErr(x.message);
    }
    setBusy(false);
  };

  return (
    <li className="rate-item">
      <div className="rate-row">
        <img src={img} alt="" loading="lazy" />
        <div className="rate-meta">
          <b>{item.name}</b>
          {prev ? <small className={`rate-st ${prev.status}`}>{'★'.repeat(prev.rating)} · {STATUS[prev.status]}</small> : <small>How was it?</small>}
        </div>
        {!open && (
          <button type="button" className="acct-link" onClick={() => setOpen(true)}>{prev ? 'Edit' : 'Rate'}</button>
        )}
      </div>
      {!open && !prev && <StarPicker value={rating} name={item.name} onPick={(n) => { setRating(n); setOpen(true); }} />}
      {open && (
        <form className="rate-form" onSubmit={save}>
          <StarPicker value={rating} name={item.name} onPick={setRating} />
          <label htmlFor={`rt-t-${item.productId}`}>Title <span>(optional)</span></label>
          <input id={`rt-t-${item.productId}`} maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Beautiful drape, rich colour" />
          <label htmlFor={`rt-b-${item.productId}`}>Your review <span>(optional)</span></label>
          <textarea id={`rt-b-${item.productId}`} rows={3} maxLength={1500} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Fabric, colour, how it draped, how it felt to wear" />
          {err && <p className="rate-err" role="alert">{err}</p>}
          <div className="rate-actions">
            <button type="submit" className="acct-primary" disabled={busy}>{busy ? 'Saving…' : prev ? 'Update review' : 'Submit review'}</button>
            <button type="button" className="acct-link" onClick={() => setOpen(false)}>Cancel</button>
          </div>
          <p className="rate-fine">We show your first name, initial and city. Reviews are checked by our store before they appear.</p>
        </form>
      )}
    </li>
  );
}

/** Inside a delivered order: rate each piece. Only items from this order, using the customer's verified purchases. */
export function RateItems({ productIds }) {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const reload = (fresh) => loadMine(fresh).then(setData).catch(() => setFailed(true));
  useEffect(() => { reload(false); }, []);

  if (failed) return null;
  if (!data) return <p className="acct-muted">Loading…</p>;
  if (!data.open) return null;
  const items = data.items.filter((i) => productIds.includes(i.productId));
  if (!items.length) return null;
  return (
    <div className="rate-box">
      <h5>Rate your order</h5>
      <ul>{items.map((i) => <RateOne key={i.productId} item={i} onSaved={() => reload(true)} />)}</ul>
    </div>
  );
}

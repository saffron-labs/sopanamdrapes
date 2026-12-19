import { useEffect, useState } from 'react';
import { ago, fetchProductReviews, reviewsLive } from '../../lib/reviews';
import { ratingOf, ratingText, Stars, toneOf } from './Rating';

const Tick = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
);

function Summary({ s }) {
  return (
    <div className="rv-sum">
      <div className="rv-big">
        <b>{ratingText(s.avg)}<span aria-hidden="true">★</span></b>
        <span>{s.count} {s.count === 1 ? 'rating' : 'ratings'}</span>
        <small>by verified buyers</small>
      </div>
      <ol className="rv-bars" aria-label="Ratings by stars">
        {[5, 4, 3, 2, 1].map((n) => {
          const c = s.dist?.[n] || 0;
          return (
            <li key={n}>
              <span>{n}★</span>
              <span className={`rv-bar ${toneOf(n)}`}><i style={{ width: `${s.count ? (c / s.count) * 100 : 0}%` }} /></span>
              <span className="rv-n">{c}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function ReviewCard({ r }) {
  return (
    <article className="rv-card">
      <div className="rv-head">
        <span className={`sdr-badge ${toneOf(r.rating)}`} aria-label={`${r.rating} out of 5`}><b>{r.rating}</b><span aria-hidden="true">★</span></span>
        {r.title && <strong>{r.title}</strong>}
      </div>
      {r.body && <p className="rv-body">{r.body}</p>}
      <p className="rv-by">
        <span>{r.author}{r.city ? `, ${r.city}` : ''}</span>
        <span className="rv-ver"><Tick /> Verified buyer</span>
        <span>{ago(r.createdAt)}</span>
      </p>
      {r.reply && (
        <div className="rv-reply"><b>Reply from Sopanam Drapes</b><p>{r.reply}</p></div>
      )}
    </article>
  );
}

/**
 * Ratings and reviews on a product page. Only approved reviews from customers whose order was delivered.
 * With none yet, a short honest note instead of an empty score.
 */
export function ReviewsSection({ id, noun = 'saree' }) {
  const known = ratingOf(id);
  const [data, setData] = useState(null);
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setData(null);
    setPage(1);
    if (!reviewsLive || !known) return;
    let off = false;
    fetchProductReviews(id).then((d) => !off && setData(d)).catch(() => {});
    return () => { off = true; };
  }, [id, known]);

  const more = async () => {
    setBusy(true);
    try {
      const d = await fetchProductReviews(id, page + 1);
      setData((cur) => ({ ...d, reviews: [...(cur?.reviews || []), ...d.reviews] }));
      setPage((p) => p + 1);
    } catch { /* keep what is shown */ }
    setBusy(false);
  };

  const summary = data?.summary || (known ? { avg: known.avg, count: known.count, dist: null } : null);
  return (
    <section className="rv" id="reviews" aria-labelledby="rv-h">
      <div className="rv-top">
        <h2 id="rv-h">Ratings &amp; reviews</h2>
        {summary && <Stars value={summary.avg} size={15} />}
      </div>
      {!summary ? (
        <p className="rv-empty">
          No ratings yet. Only customers who bought this {noun} can rate it, once it has been delivered to them, so every rating here is from a real order.
        </p>
      ) : (
        <>
          {data ? <Summary s={summary} /> : <p className="rv-empty">Loading reviews…</p>}
          <div className="rv-list">
            {(data?.reviews || []).map((r) => <ReviewCard key={r.id} r={r} />)}
          </div>
          {data?.more && <button type="button" className="rv-more" onClick={more} disabled={busy}>{busy ? 'Loading…' : 'Show more reviews'}</button>}
          <p className="rv-note">Reviews come only from customers whose order was delivered, and are checked by our store before they appear.</p>
        </>
      )}
    </section>
  );
}

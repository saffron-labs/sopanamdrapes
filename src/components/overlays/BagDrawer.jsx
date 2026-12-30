import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useShop } from '../../context/ShopContext';
import { RULES } from '../../data/catalog';
import { inr } from '../../lib/format';
import { describeItem } from './BagLine';
import { RatingBadge } from '../trust/Rating';
import { Journey } from './Journey';

function Upsell({ bag }) {
  const bare = bag.find((b) => b.kind !== 'orn' && !(b.names && b.names.length));
  if (bare) {
    return (
      <Link className="bag-upsell" to={`/styling-room.html?style=${bare.sid}`}>
        <b>Complete this saree</b>
        <span>Pick its accessories in the Styling Room. {RULES.bundleMinPieces} or more pieces: {RULES.bundlePercent}% off.</span>
        <i aria-hidden="true">→</i>
      </Link>
    );
  }
  if (!bag.some((b) => b.kind !== 'orn')) {
    return (
      <Link className="bag-upsell" to="/styling-room.html">
        <b>Find the saree for these</b>
        <span>Pair your accessories with a saree in the Styling Room.</span>
        <i aria-hidden="true">→</i>
      </Link>
    );
  }
  return null;
}

export function BagDrawer() {
  const { bag, overlay, closeOverlay, removeItem, openCheckout } = useShop();
  const open = overlay === 'bag';
  const closeRef = useRef(null);
  const n = bag.length;

  useEffect(() => {
    if (open) closeRef.current?.focus();
  }, [open]);

  return (
    <aside className="bag" id="bag" hidden={!open} aria-label="Your bag">
      <h2>Your bag</h2>
      <p className="eyebrow">{n ? `${n} ${n === 1 ? 'item' : 'items'}` : ''}</p>
      <div>
        <Journey at={2} />
      </div>
      <div className="items">
        {n === 0 ? (
          <div className="empty">
            Your bag is empty.
            <br />
            <Link className="btn small" to="/styling-room.html" style={{ marginTop: 14 }} onClick={closeOverlay}>
              Start in the Styling Room
            </Link>
          </div>
        ) : (
          bag.map((item, i) => {
            const d = describeItem(item);
            return (
              <div className="bi" key={i}>
                <div>
                  <img src={d.img} alt={d.isOrn ? d.title : d.name} />
                </div>
                <div>
                  <div className="t">{d.title}</div>
                  <RatingBadge id={d.id} className="in-bag" />
                  <div className="d">{d.detail}</div>
                  {d.out && <div className="d bag-out">Sold out for now. Remove it to order the rest.</div>}
                  <div className="f">
                    <span>{inr(item.total)}</span>
                    <button type="button" onClick={() => removeItem(i)}>
                      Remove
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
      <div onClick={(e) => e.target.closest('a') && closeOverlay()}>
        {n > 0 && (
          <>
            <Upsell bag={bag} />
            <div className="row total">
              <span>Subtotal</span>
              <span>{inr(bag.reduce((total, b) => total + b.total, 0))}</span>
            </div>
            <button className="btn bag-go" type="button" onClick={openCheckout}>
              Buy now <span aria-hidden="true">→</span>
            </button>
            <p className="bag-fine">{RULES.onlinePayments ? 'UPI, cards or cash on delivery.' : 'Cash on delivery.'} Ships within {RULES.delivery.dispatchDays} working {RULES.delivery.dispatchDays === 1 ? 'day' : 'days'}.</p>
          </>
        )}
      </div>
      <button ref={closeRef} className="btn ghost small" type="button" style={{ marginTop: 12, justifyContent: 'center' }} onClick={closeOverlay}>
        Keep browsing
      </button>
    </aside>
  );
}

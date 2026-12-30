import { Link } from 'react-router-dom';
import { soldOut } from '../../data/catalog';
import { prepareCarry } from '../../lib/carry';
import { useShop } from '../../context/ShopContext';
import { inr } from '../../lib/format';
import { offText } from '../../lib/festive';
import { BagIcon } from '../icons';
import { SareeImg } from './SareeImg';
import { WishButton } from './WishButton';
import { RatingBadge } from '../trust/Rating';

export function SareeCard({ saree: s }) {
  const { addSareeOnly } = useShop();
  const to = `/styling-room.html?style=${s.id}`;
  const page = `/saree.html?id=${s.id}`;
  const out = soldOut(s);
  const carry = (e) => prepareCarry(e.currentTarget.closest('.card')?.querySelector('.art img:not(.alt)'));

  return (
    <article className="card catalog-card card-a" data-ctx={`saree:${s.id}`}>
      <div className="art">
        <Link className="art-link" to={page} aria-label={`View ${s.name}`}>
          <SareeImg id={s.id} alt={`${s.name}, ${s.tone}, worn by a model`} />
          <SareeImg id={s.id} shot="detail" alt={`Weave detail of the ${s.name}`} className="alt" />
        </Link>
        {out ? <span className="card-badge out">Sold out</span> : s.disc > 0 && <span className={`card-badge${s.fest ? ' fest' : ''}`}>{offText(s)}</span>}
        <span className="card-dots" aria-hidden="true"><i /><i /></span>
        <RatingBadge id={s.id} className="on-photo" />
        <WishButton id={s.id} name={s.name} />
      </div>
      <div className="card-copy">
        <h3>
          <Link to={page}>
            {s.name}
          </Link>
        </h3>
        <div className="meta">{[s.tone, s.fabric].filter(Boolean).join(', ')}</div>
        <p className="card-desc">{s.blouse}</p>
        <div className="card-foot">
          <div className="price">
            {s.disc > 0 && <s>{inr(s.mrp)}</s>}
            <b>{inr(s.eff)}</b>
          </div>
          <button className="card-go" type="button" disabled={out} aria-label={out ? undefined : `Add the ${s.name} to your bag`} onClick={() => addSareeOnly(s.id)}>
            {out ? 'Sold out' : <>Add to bag <span aria-hidden="true">+</span></>}
          </button>
        </div>
      </div>
      <div className="actions">
        <Link className="card-style" to={to} onClick={carry}>
          Style it
        </Link>
      </div>
    </article>
  );
}

import { Link } from 'react-router-dom';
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
  const carry = (e) => prepareCarry(e.currentTarget.closest('.card')?.querySelector('.art img:not(.alt)'));

  return (
    <article className="card catalog-card card-a" data-ctx={`saree:${s.id}`}>
      <div className="art">
        <Link className="art-link" to={page} aria-label={`View ${s.name}`}>
          <SareeImg id={s.id} alt={`${s.name}, ${s.tone}, worn by a model`} />
          <SareeImg id={s.id} shot="detail" alt={`Weave detail of the ${s.name}`} className="alt" />
        </Link>
        {s.disc > 0 && <span className={`card-badge${s.fest ? ' fest' : ''}`}>{offText(s)}</span>}
        <span className="card-dots" aria-hidden="true"><i /><i /></span>
        <RatingBadge id={s.id} className="on-photo" />
        <WishButton id={s.id} name={s.name} />
        <button className="quick-add" type="button" aria-label={`Add the ${s.name} to your bag`} onClick={() => addSareeOnly(s.id)}>
          <BagIcon />
        </button>
      </div>
      <div className="card-copy">
        <h3>
          <Link to={page}>
            {s.name}
          </Link>
        </h3>
        <div className="meta">{s.tone}, {s.fabric}</div>
        <p className="card-desc">{s.blouse}</p>
        <div className="card-foot">
          <div className="price">
            {s.disc > 0 && <s>{inr(s.mrp)}</s>}
            <b>{inr(s.eff)}</b>
          </div>
          <Link className="card-go" to={to} onClick={carry}>
            Style it <span aria-hidden="true">↗</span>
          </Link>
        </div>
      </div>
      <div className="actions">
        <button className="catalog-quick" type="button" onClick={() => addSareeOnly(s.id)}>
          or add the saree only
        </button>
      </div>
    </article>
  );
}

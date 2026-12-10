import { Link } from 'react-router-dom';
import { prepareCarry } from '../../lib/carry';
import { useShop } from '../../context/ShopContext';
import { inr } from '../../lib/format';
import { BagIcon } from '../icons';
import { SareeImg } from './SareeImg';
import { WishButton } from './WishButton';

export function SareeCard({ saree: s }) {
  const { addSareeOnly } = useShop();
  const to = `/styling-room.html?style=${s.id}`;
  const page = `/saree.html?id=${s.id}`;
  const carry = (e) => prepareCarry(e.currentTarget.closest('.card')?.querySelector('.art img:not(.alt)'));

  return (
    <article className="card catalog-card" data-ctx={`saree:${s.id}`}>
      <div className="art">
        <Link className="art-link" to={page} aria-label={`View ${s.name}`}>
          <SareeImg id={s.id} alt={`${s.name}, ${s.tone}, worn by a model`} />
          <SareeImg id={s.id} shot="detail" alt={`Weave detail of the ${s.name}`} className="alt" />
        </Link>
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
        <div className="meta">{s.tone}</div>
        <div className="price">
          <b>{inr(s.eff)}</b>
          {s.disc > 0 && <s>{inr(s.mrp)}</s>}
          {s.disc > 0 && <i>{Math.round((1 - s.eff / s.mrp) * 100)}% off</i>}
        </div>
      </div>
      <div className="actions">
        <Link className="btn catalog-add-btn" to={to} onClick={carry}>
          Style this saree <span aria-hidden="true">→</span>
        </Link>
        <button className="catalog-quick" type="button" onClick={() => addSareeOnly(s.id)}>
          or add the saree only
        </button>
      </div>
    </article>
  );
}

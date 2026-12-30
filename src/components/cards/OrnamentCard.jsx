import { Link } from 'react-router-dom';
import { ORN, SLOT_LABEL, soldOut } from '../../data/catalog';
import { accessoryLink } from '../../lib/ornPhotos';
import { useShop } from '../../context/ShopContext';
import { inr } from '../../lib/format';
import { offText } from '../../lib/festive';
import { BagIcon } from '../icons';
import { OrnImg } from './SareeImg';
import { WishButton } from './WishButton';
import { RatingBadge } from '../trust/Rating';

export function OrnamentCard({ id }) {
  const { addOrnament } = useShop();
  const o = ORN[id];
  if (!o) return null;
  const out = soldOut(o);

  return (
    <article className="card catalog-card card-a" data-ctx={`orn:${id}`}>
      <div className="art wide orn-frame">
        <Link className="art-link" to={accessoryLink(id)} aria-label={`View ${o.name}`}>
          <OrnImg id={id} alt={o.name} width="640" height="360" loading="lazy" />
        </Link>
        {out ? <span className="card-badge out">Sold out</span> : o.mrp > o.eff && <span className={`card-badge${o.fest ? ' fest' : ''}`}>{offText(o)}</span>}
        <RatingBadge id={id} className="on-photo" />
        <WishButton id={id} name={o.name} />
        {!out && (
          <button className="quick-add" type="button" aria-label={`Add the ${o.name} to your bag`} onClick={() => addOrnament(id)}>
            <BagIcon />
          </button>
        )}
      </div>
      <div className="card-copy">
        <h3>
          <Link to={accessoryLink(id)}>{o.name}</Link>
        </h3>
        <div className="meta">{SLOT_LABEL[o.slot]}</div>
        <div className="card-foot">
          <div className="price">
            {o.mrp > o.eff && <s>{inr(o.mrp)}</s>}
            <b>{inr(o.eff)}</b>
          </div>
          <button className="card-go" type="button" disabled={out} onClick={() => addOrnament(id)}>
            {out ? 'Sold out' : <>Add to bag <span aria-hidden="true">↗</span></>}
          </button>
        </div>
      </div>
    </article>
  );
}

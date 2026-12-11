import { ORN, SLOT_LABEL } from '../../data/catalog';
import { useShop } from '../../context/ShopContext';
import { inr } from '../../lib/format';
import { BagIcon } from '../icons';
import { OrnImg } from './SareeImg';
import { WishButton } from './WishButton';

export function OrnamentCard({ id }) {
  const { addOrnament } = useShop();
  const o = ORN[id];
  if (!o) return null;

  return (
    <article className="card catalog-card card-a" data-ctx={`orn:${id}`}>
      <div className="art wide orn-frame">
        <OrnImg id={id} alt={o.name} width="640" height="360" loading="lazy" />
        {o.mrp > o.eff && <span className="card-badge">{Math.round((1 - o.eff / o.mrp) * 100)}% off</span>}
        <WishButton id={id} name={o.name} />
        <button className="quick-add" type="button" aria-label={`Add the ${o.name} to your bag`} onClick={() => addOrnament(id)}>
          <BagIcon />
        </button>
      </div>
      <div className="card-copy">
        <h3>{o.name}</h3>
        <div className="meta">{SLOT_LABEL[o.slot]}</div>
        <div className="card-foot">
          <div className="price">
            {o.mrp > o.eff && <s>{inr(o.mrp)}</s>}
            <b>{inr(o.eff)}</b>
          </div>
          <button className="card-go" type="button" onClick={() => addOrnament(id)}>
            Add to bag <span aria-hidden="true">↗</span>
          </button>
        </div>
      </div>
    </article>
  );
}

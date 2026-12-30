import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ORN, RULES, SLOTS, SLOT_LABEL, soldOut } from '../data/catalog';
import { setPageContext } from '../context/shopperContext';
import { useShop } from '../context/ShopContext';
import { inr } from '../lib/format';
import { accessoryLink } from '../lib/ornPhotos';
import { OrnImg } from '../components/cards/SareeImg';
import { BagButton, Heart, Ic, PhoneFooter, SearchRow, usePhoneScreen } from './parts';
import { LogoMark } from '../components/brand/Logo';

const SORTS = [['Featured', null], ['Price: low to high', (a, b) => a.eff - b.eff], ['Price: high to low', (a, b) => b.eff - a.eff]];

function OrnCard({ o }) {
  const { addOrnament } = useShop();
  const off = o.mrp > o.eff ? Math.round((1 - o.eff / o.mrp) * 100) : 0;
  return (
    <div className="ph-card" data-ctx={`orn:${o.id}`}>
      <div className="ph-tile sq">
        <Link className="ph-tile-link" to={accessoryLink(o.id)} aria-label={`View ${o.name}`}>
          <OrnImg id={o.id} alt={o.name} loading="lazy" />
        </Link>
        <Heart id={o.id} name={o.name} />
        {soldOut(o) ? <span className="ph-tag out">Sold out</span> : off > 0 && <span className="ph-tag">{off}% off</span>}
        {!soldOut(o) && (
          <button type="button" className="ph-add" aria-label={`Add the ${o.name} to your bag`} onClick={() => addOrnament(o.id)}>
            {Ic.bag}
          </button>
        )}
      </div>
      <Link className="ph-name" to={accessoryLink(o.id)}>{o.name}</Link>
      <div className="ph-sub">{SLOT_LABEL[o.slot]}</div>
      <div className="ph-foot2">
        <div className="ph-price">
          <b>{inr(o.eff)}</b>
          {off > 0 && <s>{inr(o.mrp)}</s>}
        </div>
      </div>
    </div>
  );
}

export function PhoneOrnaments() {
  usePhoneScreen();
  const navigate = useNavigate();
  const [slot, setSlot] = useState('all');
  const [sort, setSort] = useState(0);

  useEffect(() => setPageContext({}), []);

  const list = useMemo(() => {
    const out = Object.values(ORN).filter((o) => slot === 'all' || o.slot === slot);
    const cmp = SORTS[sort][1];
    return cmp ? [...out].sort(cmp) : out;
  }, [slot, sort]);

  return (
    <main id="mainContent" className="ph ph-list" data-ctx="catalogue">
      <div className="ph-hd">
        <button type="button" className="ph-ib sq" aria-label="Back" onClick={() => (history.length > 1 ? navigate(-1) : navigate('/'))}>
          {Ic.back}
        </button>
        <h1 className="ph-title">Fine Accessories</h1>
        <BagButton square />
      </div>
      <SearchRow />
      <div className="ph-chips" role="tablist" aria-label="Accessory type">
        {[['all', 'All'], ...SLOTS].map(([key, label]) => (
          <button key={key} type="button" role="tab" aria-selected={slot === key} className={`ph-chip${slot === key ? ' on' : ''}`} onClick={() => setSlot(key)}>
            {key === 'all' ? label : SLOT_LABEL[key]}
          </button>
        ))}
      </div>
      <div className="ph-count">
        <span>{list.length} pieces · pair {RULES.bundleMinPieces} or more in the Styling Room for {RULES.bundlePercent}% off</span>
        <label>
          <select value={sort} onChange={(e) => setSort(Number(e.target.value))} aria-label="Sort">
            {SORTS.map(([name], i) => (
              <option key={name} value={i}>
                {name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="ph-grid">
        {list.map((o) => (
          <OrnCard key={o.id} o={o} />
        ))}
      </div>
      <Link className="ph-room" to="/styling-room.html">
        <span className="ph-room-i"><LogoMark /></span>
        <span>
          <b>Try it in the Styling Room</b>
          <small>See any piece on a saree before you buy</small>
        </span>
        <span aria-hidden="true">→</span>
      </Link>
      <PhoneFooter />
    </main>
  );
}

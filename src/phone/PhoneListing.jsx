import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FEATURED_ORDER, SAREES } from '../data/catalog';
import { setPageContext } from '../context/shopperContext';
import { PhoneFooter, BagButton, Ic, PhoneCard, SearchRow, usePhoneScreen } from './parts';
import { FestiveDecor } from '../components/festive/Festive';

const CHIPS = [['All', null], ['Silk', /silk/i], ['Cotton', /cotton/i], ['Organza', /organza/i], ['Georgette', /georgette/i], ['Kasavu', /kasavu/i]];
const SORTS = [['Popular', null], ['Price: low to high', (a, b) => a.eff - b.eff], ['Price: high to low', (a, b) => b.eff - a.eff]];

export function PhoneListing({ page }) {
  usePhoneScreen();
  const navigate = useNavigate();
  const [chip, setChip] = useState(0);
  const [sort, setSort] = useState(0);

  useEffect(() => {
    const t = setTimeout(() => setPageContext({ lead: page.lead, set: page.set }));
    return () => clearTimeout(t);
  }, [page]);

  const list = useMemo(() => {
    // Same rule as the desktop page: the sarees tagged for this page in the admin ("Shown in"), in featured order.
    // The Occasions page shows every saree, like on desktop. SAREES holds the live catalogue once it has loaded.
    const rank = (id) => { const i = FEATURED_ORDER.indexOf(id); return i < 0 ? Infinity : i; };
    let out = SAREES.filter((s) => page.key === 'parties' || s.worlds.includes(page.key)).sort((a, b) => rank(a.id) - rank(b.id));
    const [, re] = CHIPS[chip];
    if (re) out = out.filter((s) => re.test(s.fabric));
    const cmp = SORTS[sort][1];
    return cmp ? [...out].sort(cmp) : out;
  }, [page, chip, sort]);

  return (
    <main id="mainContent" className="ph ph-list" data-ctx="catalogue">
      <div className="ph-hd">
        <FestiveDecor />
        <button type="button" className="ph-ib sq" aria-label="Back" onClick={() => (history.length > 1 ? navigate(-1) : navigate('/'))}>
          {Ic.back}
        </button>
        <h1 className="ph-title">{page.crumb}</h1>
        <BagButton square />
      </div>
      <SearchRow />
      <div className="ph-chips" role="tablist" aria-label="Fabric">
        {CHIPS.map(([name], i) => (
          <button key={name} type="button" role="tab" aria-selected={i === chip} className={`ph-chip${i === chip ? ' on' : ''}`} onClick={() => setChip(i)}>
            {name}
          </button>
        ))}
      </div>
      <div className="ph-count">
        <span>{list.length} {list.length === 1 ? 'saree' : 'sarees'}</span>
        <label>
          Sort:{' '}
          <select value={sort} onChange={(e) => setSort(Number(e.target.value))}>
            {SORTS.map(([name], i) => (
              <option key={name} value={i}>
                {name}
              </option>
            ))}
          </select>
        </label>
      </div>
      {list.length ? (
        <div className="ph-grid">
          {list.map((s) => (
            <PhoneCard key={s.id} s={s} />
          ))}
        </div>
      ) : (
        <p className="ph-empty">No sarees in this fabric yet. Try another chip.</p>
      )}
      <PhoneFooter />
    </main>
  );
}

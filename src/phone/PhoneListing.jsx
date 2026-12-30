import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { FEATURED_ORDER, FESTIVALS, SAREES } from '../data/catalog';
import { festivalLink } from '../components/collection/Intros';
import { festivalOf, pageLook, PARTIES_TITLE, partiesOnly } from '../pages/CollectionPage';
import { setPageContext } from '../context/shopperContext';
import { PhoneFooter, BagButton, Ic, PhoneCard, SearchRow, usePhoneScreen } from './parts';

const CHIPS = [['All', null], ['Silk', /silk/i], ['Cotton', /cotton/i], ['Organza', /organza/i], ['Georgette', /georgette/i], ['Kasavu', /kasavu/i]];
const SORTS = [['Popular', null], ['Price: low to high', (a, b) => a.eff - b.eff], ['Price: high to low', (a, b) => b.eff - a.eff]];

export function PhoneListing({ page }) {
  usePhoneScreen();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const festival = festivalOf(page, params.get('festival'));
  const festName = FESTIVALS.find((f) => f.key === festival)?.name;
  const parties = partiesOnly(page, params.get('occasion'));
  const [chip, setChip] = useState(0);
  const [sort, setSort] = useState(0);

  useEffect(() => {
    const t = setTimeout(() => {
      const { lead, set } = pageLook(page);
      setPageContext({ lead: lead.id, set });
    });
    return () => clearTimeout(t);
  }, [page]);

  // The sarees on this page before the festival and fabric chips: the festival chips count from them.
  const onPage = useMemo(() => SAREES.filter((s) => (page.key === 'parties' && !parties) || s.worlds.includes(page.key)), [page, parties]);
  const fests = page.key === 'festive' ? FESTIVALS.filter((f) => f.key === festival || onPage.some((s) => s.festivals?.includes(f.key))) : [];

  const list = useMemo(() => {
    // Same rule as the desktop page: the sarees tagged for this page in the admin ("Shown in"), in featured order.
    // /occasions.html shows every saree, like on desktop. SAREES holds the live catalogue once it has loaded.
    const rank = (id) => { const i = FEATURED_ORDER.indexOf(id); return i < 0 ? Infinity : i; };
    let out = onPage.filter((s) => !festival || s.festivals?.includes(festival)).sort((a, b) => rank(a.id) - rank(b.id));
    const [, re] = CHIPS[chip];
    if (re) out = out.filter((s) => re.test(s.fabric));
    const cmp = SORTS[sort][1];
    return cmp ? [...out].sort(cmp) : out;
  }, [onPage, festival, chip, sort]);

  return (
    <main id="mainContent" className="ph ph-list" data-ctx="catalogue">
      <div className="ph-hd">
        <button type="button" className="ph-ib sq" aria-label="Back" onClick={() => (history.length > 1 ? navigate(-1) : navigate('/'))}>
          {Ic.back}
        </button>
        <h1 className="ph-title">{festName ? `${festName} sarees` : parties ? PARTIES_TITLE : page.crumb}</h1>
        <BagButton square />
      </div>
      <SearchRow />
      {fests.length > 0 && (
        <div className="ph-chips ph-fest-chips" role="group" aria-label="Festival">
          {[{ key: null, name: 'All festive' }, ...fests].map((f) => (
            <button
              key={f.name}
              type="button"
              aria-pressed={festival === f.key}
              className={`ph-chip${festival === f.key ? ' on' : ''}`}
              onClick={() => navigate(festivalLink(f.key).replace('#collection', ''), { replace: true })}
            >
              {f.name}
              <small>{f.key ? onPage.filter((s) => s.festivals?.includes(f.key)).length : onPage.length}</small>
            </button>
          ))}
        </div>
      )}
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
        <p className="ph-empty">
          {festName && !onPage.some((s) => s.festivals?.includes(festival)) ? (
            <>
              No {festName} sarees yet.{' '}
              <button type="button" className="link-btn" onClick={() => navigate('/festive.html', { replace: true })}>
                See all festive sarees
              </button>
            </>
          ) : (
            'No sarees in this fabric yet. Try another chip.'
          )}
        </p>
      )}
      <PhoneFooter />
    </main>
  );
}

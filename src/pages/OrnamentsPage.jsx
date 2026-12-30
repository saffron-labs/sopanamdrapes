import { useEffect, useState } from 'react';
import { HOUSE_EDITS, ORN, RULES, SLOTS } from '../data/catalog';
import { EDIT_EXCLUDE } from '../data/pages';
import { setPageContext } from '../context/shopperContext';
import { inr } from '../lib/format';
import { OrnamentCard } from '../components/cards/OrnamentCard';
import { CatalogShell, FilterCheck, FilterGroup, LotusArt, PriceRange } from '../components/collection/CatalogShell';
import { sortList } from '../lib/sort';
import { useFlip } from '../lib/flip';
import { RevealHeading } from '../components/RevealHeading';
import { HouseEditCard } from '../components/collection/HouseEditCard';
import { Footer } from '../components/layout/Footer';
import { PageBanner } from '../components/collection/PageBanner';
import { SITE } from '../data/site';

/** The slider ends just above the dearest accessory in the shop. */
const topPrice = () => Math.max(1000, Math.ceil(Math.max(0, ...Object.values(ORN).map((o) => o.eff)) / 500) * 500);

export function OrnamentsPage() {
  const [types, setTypes] = useState(() => new Set());
  const [onOffer, setOnOffer] = useState(false);
  const [maxPrice, setMaxPrice] = useState(topPrice);
  const [sort, setSort] = useState('featured');
  const [view, setView] = useState('grid');

  useEffect(() => setPageContext({}), []);

  function reset() {
    setTypes(new Set());
    setOnOffer(false);
    setMaxPrice(topPrice());
    setSort('featured');
  }

  const list = sortList(
    Object.values(ORN).filter((o) => (!types.size || types.has(o.slot)) && (!onOffer || o.mrp > o.eff) && o.eff <= maxPrice),
    sort,
    (o) => o.eff
  );

  const gridRef = useFlip([list.map((o) => o.id).join(), view]);

  const filters = (
    <>
      <FilterGroup title="Category">
        <div className="filter-checks">
          {SLOTS.map(([key, label]) => (
            <FilterCheck
              key={key}
              checked={types.has(key)}
              onChange={(on) =>
                setTypes((current) => {
                  const next = new Set(current);
                  if (on) next.add(key);
                  else next.delete(key);
                  return next;
                })
              }
            >
              {label}
            </FilterCheck>
          ))}
        </div>
      </FilterGroup>
      <FilterGroup title="Selection">
        <FilterCheck checked={onOffer} onChange={setOnOffer}>
          On offer
        </FilterCheck>
      </FilterGroup>
      <PriceRange
        min={500}
        max={topPrice()}
        step={100}
        value={maxPrice}
        onChange={setMaxPrice}
        ariaLabel="Maximum accessory price"
        rangeLabel={`₹500 – ${inr(topPrice())}`}
        valueLabel={`Up to ${inr(maxPrice)}`}
      />
      <LotusArt />
    </>
  );

  return (
    <>
    <PageBanner pageKey={'ornaments'} />
    <main id="mainContent">
      <CatalogShell
        gridRef={gridRef}
        crumb="Accessories"
        filterLabel="Filter accessories"
        title={SITE.collections.ornaments.title || 'Fine Accessories'}
        sub={SITE.collections.ornaments.sub || `${Object.keys(ORN).length} pieces. Pair ${RULES.bundleMinPieces} or more with a saree in the Styling Room for ${RULES.bundlePercent}% off.`}
        count={`${list.length} ${list.length === 1 ? 'piece' : 'pieces'}`}
        sort={sort}
        onSort={setSort}
        view={view}
        onView={setView}
        onReset={reset}
        filters={filters}
        gridClass="orn"
      >
        {list.length ? (
          list.map((o) => <OrnamentCard key={o.id} id={o.id} />)
        ) : (
          <div className="empty">
            No accessories match these filters.{' '}
            <button className="link-btn" type="button" onClick={reset}>
              Reset filters
            </button>
          </div>
        )}
      </CatalogShell>

      <div className="wrap">
        <section>
          <div className="head">
            <RevealHeading>Wear them with a saree</RevealHeading>
            <p>Begin from a curated chapter.</p>
          </div>
          <div className="edits" id="edits">
            {HOUSE_EDITS.filter((e) => e.key !== EDIT_EXCLUDE.ornaments).map((edit) => (
              <HouseEditCard key={edit.key} edit={edit} />
            ))}
          </div>
        </section>
        <Footer />
      </div>
    </main>
    </>
  );
}

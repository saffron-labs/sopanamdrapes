import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { COLOR_SWATCHES, FEATURED_ORDER, fabricName, FESTIVALS, HOUSE_EDITS, ORN, SAREES, SLOTS, TONE_GROUP, WORLDS, leadSaree, ornSrc } from '../data/catalog';
import { EDIT_EXCLUDE } from '../data/pages';
import { setPageContext } from '../context/shopperContext';
import { inr } from '../lib/format';
import { lookTotals } from '../lib/looks';
import { OrnamentCard } from '../components/cards/OrnamentCard';
import { SareeCard } from '../components/cards/SareeCard';
import { SareeImg } from '../components/cards/SareeImg';
import { CatalogShell, FilterCheck, FilterGroup, LotusArt, PriceRange } from '../components/collection/CatalogShell';
import { sortList } from '../lib/sort';
import { useFlip } from '../lib/flip';
import { RevealHeading } from '../components/RevealHeading';
import { HouseEditCard } from '../components/collection/HouseEditCard';
import { FestiveIntro, festivalLink } from '../components/collection/Intros';
import { Footer } from '../components/layout/Footer';
import { PageBanner } from '../components/collection/PageBanner';

/** Read when the page draws, not when the file loads: the owner's sarees arrive in between. */
const fabrics = () => [...new Set(SAREES.map((s) => s.fabric).filter(Boolean))].sort();
/** The slider ends just above the dearest saree, so nothing is ever out of reach. */
const topPrice = () => Math.max(15000, Math.ceil(Math.max(...SAREES.map((s) => s.eff)) / 1000) * 1000);

function initialFilters(page, fabric, parties) {
  return {
    occasions: new Set(page.key === 'parties' && !parties ? [] : [page.key]),
    colors: new Set(),
    // A fabric with no saree right now stays picked: the page then says so instead of showing everything.
    fabrics: new Set(fabric ? [fabricName(fabric)] : []),
    maxPrice: topPrice(),
  };
}

/** /occasions.html lists every saree; with ?occasion=parties only the ones the owner shows under Occasions, once there are any. */
export const partiesOnly = (page, value) => page.key === 'parties' && value === 'parties' && SAREES.some((s) => s.worlds.includes('parties'));
export const PARTIES_TITLE = 'Occasions & parties';

/** ?festival=onam on the Festive page: the festival to show, or null for all festive sarees. */
export const festivalOf = (page, value) => (page.key === 'festive' && FESTIVALS.some((f) => f.key === value) ? value : null);

/**
 * The Festive page's festival chips: All, then each festival with at least one saree here (the one picked always shows).
 * Picking one changes ?festival= in the address, so a festival view can be shared.
 */
function FestivalChips({ sarees, active, onPick }) {
  const counts = Object.fromEntries(FESTIVALS.map((f) => [f.key, sarees.filter((s) => s.festivals?.includes(f.key)).length]));
  const shown = FESTIVALS.filter((f) => counts[f.key] || f.key === active);
  if (!shown.length) return null;
  return (
    <div className="fest-chips" role="group" aria-label="Festival">
      <button type="button" className="fest-chip" aria-pressed={!active} onClick={() => onPick(null)}>
        All festive <span>{sarees.length}</span>
      </button>
      {shown.map((f) => (
        <button key={f.key} type="button" className="fest-chip" aria-pressed={active === f.key} onClick={() => onPick(f.key)}>
          {f.name} <span>{counts[f.key]}</span>
        </button>
      ))}
    </div>
  );
}

const toggled = (set, value, on) => {
  const next = new Set(set);
  if (on) next.add(value);
  else next.delete(value);
  return next;
};

/** The page's lead saree with its ornament set. A stand-in for a saree that is gone brings its own accessories. */
export function pageLook(page) {
  const lead = leadSaree(page.lead, page.key);
  return { lead, set: lead.id === page.lead ? page.set : lead.combo };
}

/** "Complete the look in the Styling Room": the page's lead saree with its ornament set. */
function RoomInvite({ lead: s, set }) {
  const t = lookTotals(s, set);
  const url = `/styling-room.html?style=${s.id}&sel=${t.ids.join(',')}`;
  const n = t.ids.length;

  return (
    <section id="look" className="room-invite full-bleed-edge" aria-label="Style this edit in the Styling Room">
      <div className="wrap ri-in">
        <Link className="ri-art" to={url} aria-hidden="true" tabIndex={-1}>
          <SareeImg id={s.id} />
          <span className="ri-orn">
            {t.ids.slice(0, 4).map((id) => (
              <img key={id} src={ornSrc(id)} alt="" loading="lazy" />
            ))}
            {n > 4 && <i>+{n - 4}</i>}
          </span>
        </Link>
        <div className="ri-copy">
          <h2>Complete the look in the Styling Room</h2>
          <p>
            The {s.name} with {n ? `${n} matching ${n === 1 ? 'accessory' : 'accessories'}` : 'accessories of your choice'}
            {n ? ', ' + inr(t.total) : ''}. See it from every angle, swap pieces, or let Sakhi style it for you.
          </p>
        </div>
        <div className="ri-cta">
          <Link className="btn" to={url}>
            Open this look
          </Link>
          <Link className="btn ghost" to="/styling-room.html?sakhi=1">
            Ask Sakhi
          </Link>
        </div>
      </div>
    </section>
  );
}

export function CollectionPage({ page }) {
  const [params] = useSearchParams();
  const fabricParam = params.get('fabric');
  const navigate = useNavigate();
  const festival = festivalOf(page, params.get('festival'));
  const festName = FESTIVALS.find((f) => f.key === festival)?.name;
  // A chip swaps the festival in place (no new history entry); the cards above push one, so back returns.
  const pickFestival = (key) => navigate(festivalLink(key), { replace: true });
  const parties = partiesOnly(page, params.get('occasion'));
  const [filters, setFilters] = useState(() => initialFilters(page, fabricParam, parties));

  // Category cards link here with ?fabric=...; follow it when the shopper picks another card.
  useEffect(() => setFilters(initialFilters(page, fabricParam, parties)), [page, fabricParam, parties]);
  const [sort, setSort] = useState('featured');
  const [view, setView] = useState('grid');

  const { lead, set } = pageLook(page);
  const picks = SLOTS.filter(([key]) => ORN[set[key]]);
  const max = topPrice();

  useEffect(() => setPageContext({ lead: lead.id, set }), [lead, set]);

  const update = (patch) => setFilters((f) => ({ ...f, ...patch }));

  function reset() {
    setFilters({ occasions: new Set(), colors: new Set(), fabrics: new Set(), maxPrice: topPrice() });
    setSort('featured');
    if (festival) pickFestival(null);
  }

  // Everything on this page before the festival is applied: the chips count from it.
  const onPage = SAREES.filter((s) => !filters.occasions.size || s.worlds.some((w) => filters.occasions.has(w)));

  const list = sortList(
    SAREES.filter((s) => {
      if (festival && !s.festivals?.includes(festival)) return false;
      if (filters.occasions.size && !s.worlds.some((w) => filters.occasions.has(w))) return false;
      if (filters.colors.size && !filters.colors.has(TONE_GROUP[s.id])) return false;
      if (filters.fabrics.size && !filters.fabrics.has(s.fabric)) return false;
      return s.eff <= filters.maxPrice;
    }),
    sort,
    (s) => s.eff,
    FEATURED_ORDER
  );

  const gridRef = useFlip([list.map((s) => s.id).join(), view]);

  const missing = [...filters.fabrics].find((f) => !SAREES.some((s) => s.fabric === f));

  const filterControls = (
    <>
      <FilterGroup title="Occasion">
        <div className="filter-checks">
          {WORLDS.map((w) => (
            <FilterCheck key={w.key} checked={filters.occasions.has(w.key)} onChange={(on) => update({ occasions: toggled(filters.occasions, w.key, on) })}>
              {w.name}
            </FilterCheck>
          ))}
        </div>
      </FilterGroup>
      {page.key === 'festive' && (
        <FilterGroup title="Festival">
          <div className="filter-checks">
            {FESTIVALS.filter((f) => f.key === festival || onPage.some((s) => s.festivals?.includes(f.key))).map((f) => (
              <FilterCheck key={f.key} checked={festival === f.key} onChange={(on) => pickFestival(on ? f.key : null)}>
                {f.name}
              </FilterCheck>
            ))}
          </div>
        </FilterGroup>
      )}
      <FilterGroup title="Colour">
        <div className="color-swatches">
          {COLOR_SWATCHES.map(([key, label, hex]) => (
            <button
              key={key}
              className="swatch-btn"
              type="button"
              aria-pressed={filters.colors.has(key)}
              aria-label={label}
              title={label}
              style={{ '--swatch': hex }}
              onClick={() => update({ colors: toggled(filters.colors, key, !filters.colors.has(key)) })}
            />
          ))}
          <button className="swatch-btn swatch-reset" type="button" aria-label="All colours" title="All colours" onClick={() => update({ colors: new Set() })}>
            +
          </button>
        </div>
      </FilterGroup>
      <FilterGroup title="Fabric">
        <div className="filter-checks">
          {fabrics().map((f) => (
            <FilterCheck key={f} checked={filters.fabrics.has(f)} onChange={(on) => update({ fabrics: toggled(filters.fabrics, f, on) })}>
              {f}
            </FilterCheck>
          ))}
        </div>
      </FilterGroup>
      <PriceRange
        min={1000}
        max={max}
        step={500}
        value={filters.maxPrice}
        onChange={(maxPrice) => update({ maxPrice })}
        ariaLabel="Maximum price"
        rangeLabel={`₹1,000 – ${inr(max)}`}
        valueLabel={`Up to ${inr(filters.maxPrice)}`}
      />
      <LotusArt />
    </>
  );

  const edits = HOUSE_EDITS.filter((e) => e.key !== EDIT_EXCLUDE[page.key]);

  return (
    <>
    <PageBanner pageKey={page.key} />
    <main id="mainContent">
      {page.intro === 'festive' && <FestiveIntro crumb={page.crumb} active={festival} />}

      <CatalogShell
        gridRef={gridRef}
        crumb={page.intro ? null : parties ? PARTIES_TITLE : page.crumb}
        filterLabel="Filter collection"
        title={festName ? `${festName} sarees` : parties ? PARTIES_TITLE : page.title}
        sub={festName ? `Sarees picked for ${festName}, with matching accessories in the Styling Room.` : parties ? 'Sarees for receptions, parties and every evening out.' : page.sub}
        above={page.key === 'festive' ? <FestivalChips sarees={onPage} active={festival} onPick={pickFestival} /> : null}
        count={`${list.length} ${list.length === 1 ? 'saree' : 'sarees'}`}
        sort={sort}
        onSort={setSort}
        view={view}
        onView={setView}
        onReset={reset}
        filters={filterControls}
      >
        {list.length ? (
          list.map((s) => <SareeCard key={s.id} saree={s} />)
        ) : festName ? (
          <div className="empty">
            No {festName} sarees yet.{' '}
            <button className="link-btn" type="button" onClick={() => pickFestival(null)}>
              See all festive sarees
            </button>
          </div>
        ) : missing ? (
          <div className="empty">
            No {missing} sarees yet.{' '}
            <button className="link-btn" type="button" onClick={reset}>
              See all sarees
            </button>
          </div>
        ) : (
          <div className="empty">
            No sarees match these filters.{' '}
            <button className="link-btn" type="button" onClick={reset}>
              Show all matching drapes
            </button>
          </div>
        )}
      </CatalogShell>

      <RoomInvite lead={lead} set={set} />

      <div className="wrap">
        {picks.length > 0 && (
          <section id="picksWrap">
            <div className="head">
              <RevealHeading>Jewellery in this set</RevealHeading>
              <p>
                <Link className="editorial-link" to="/accessories.html">
                  See all accessories <span aria-hidden="true">→</span>
                </Link>
              </p>
            </div>
            <div className="catalog-grid grid orn" id="picks">
              {picks.map(([key]) => (
                <OrnamentCard key={key} id={set[key]} />
              ))}
            </div>
          </section>
        )}
        <section>
          <div className="head">
            <RevealHeading>Other chapters</RevealHeading>
          </div>
          <div className="edits" id="edits">
            {edits.map((edit) => (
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

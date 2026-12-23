import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { RevealHeading } from '../RevealHeading';

const Caret = ({ up = true }) => (
  <svg className="filter-caret" viewBox="0 0 24 24" aria-hidden="true">
    <path d={up ? 'M18 15l-6-6-6 6' : 'M6 9l6 6 6-6'} fill="none" stroke="currentColor" strokeWidth="2" />
  </svg>
);

export function FilterGroup({ title, caretDown = false, children }) {
  return (
    <div className="filter-group">
      <h4 className="filter-group-title">
        <span>{title}</span>
        <Caret up={!caretDown} />
      </h4>
      {children}
    </div>
  );
}

export function FilterCheck({ checked, onChange, children }) {
  return (
    <label className="filter-check">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{children}</span>
    </label>
  );
}

export function PriceRange({ min, max, step, value, onChange, rangeLabel, valueLabel, ariaLabel }) {
  return (
    <FilterGroup title="Price Range" caretDown>
      <input
        className="range-slider"
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={ariaLabel}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <div className="range-labels">
        <span>{rangeLabel}</span>
        <strong>{valueLabel}</strong>
      </div>
    </FilterGroup>
  );
}

export function LotusArt() {
  return <img className="filter-lotus-art" src="img/bg-lotus-motif.png" alt="" aria-hidden="true" width="1024" height="1024" loading="lazy" />;
}

/** Phones and tablets: the filter panel slides in behind a "Filters" button. */
function useFilterDrawer() {
  const [open, setOpen] = useState(false);
  const toggleRef = useRef(null);
  const panelRef = useRef(null);

  const wasOpen = useRef(false);
  useEffect(() => {
    document.body.classList.toggle('filters-open', open);
    if (open) panelRef.current?.querySelector('input, button')?.focus({ preventScroll: true });
    else if (wasOpen.current) toggleRef.current?.focus({ preventScroll: true });
    wasOpen.current = open;
  }, [open]);

  useEffect(() => () => document.body.classList.remove('filters-open'), []);

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && open && setOpen(false);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  return { open, setOpen, toggleRef, panelRef };
}

/**
 * The filterable catalogue block shared by the collection pages and Accessories:
 * filter sidebar, title, sort, grid/list toggle and the grid itself.
 */
export function CatalogShell({ gridRef, crumb, filterLabel, title, sub, count, sort, onSort, view, onView, onReset, filters, gridClass, above, children }) {
  const { open, setOpen, toggleRef, panelRef } = useFilterDrawer();

  return (
    <section className="subpage-wrap-band">
      <img className="margin-botanical margin-botanical-left" src="img/bg-botanical-branch.png" alt="" aria-hidden="true" width="896" height="1200" loading="lazy" />
      <div className="wrap">
        {crumb && (
          <div className="subpage-crumbs">
            <Link to="/">Home</Link> / {crumb}
          </div>
        )}
        <div className="catalog-split" id="collection">
          <aside className="filter-panel" aria-label={filterLabel} ref={panelRef}>
            <div className="filter-head">
              <h2>Filter by</h2>
              <button className="filter-reset-top" type="button" onClick={onReset}>
                Reset
              </button>
            </div>
            <div id="filterControls">{filters}</div>
            <button className="btn filter-apply" type="button" onClick={() => setOpen(false)}>
              Show results
            </button>
          </aside>
          <div className="catalog-main">
            <div className="catalog-topbar">
              <div>
                <RevealHeading key={title}>{title}</RevealHeading>
                <p className="catalog-topbar-sub">{sub}</p>
                <p className="eyebrow" style={{ marginTop: 8 }}>
                  {count}
                </p>
              </div>
              <div className="catalog-controls">
                <button
                  ref={toggleRef}
                  className="filter-toggle"
                  type="button"
                  aria-expanded={open}
                  onClick={() => setOpen(!open)}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M4 7h10M18 7h2M4 17h2M10 17h10" />
                    <circle cx="16" cy="7" r="2" />
                    <circle cx="8" cy="17" r="2" />
                  </svg>
                  Filters
                </button>
                <label className="sort-label">
                  Sort by:
                  <select className="sort-select" value={sort} onChange={(e) => onSort(e.target.value)}>
                    <option value="featured">Featured</option>
                    <option value="price-asc">Price: Low to High</option>
                    <option value="price-desc">Price: High to Low</option>
                  </select>
                </label>
                <div className="view-toggle-group" role="group" aria-label="View layout">
                  <button className="view-toggle-btn" type="button" aria-pressed={view === 'grid'} aria-label="Grid view" onClick={() => onView('grid')}>
                    <svg viewBox="0 0 24 24">
                      <rect x="3" y="3" width="7" height="7" />
                      <rect x="14" y="3" width="7" height="7" />
                      <rect x="3" y="14" width="7" height="7" />
                      <rect x="14" y="14" width="7" height="7" />
                    </svg>
                  </button>
                  <button className="view-toggle-btn" type="button" aria-pressed={view === 'list'} aria-label="List view" onClick={() => onView('list')}>
                    <svg viewBox="0 0 24 24">
                      <path d="M4 7h16M4 12h16M4 17h16" />
                    </svg>
                  </button>
                </div>
              </div>
            </div>
            {above}
            <div ref={gridRef} className={`catalog-grid grid${gridClass ? ' ' + gridClass : ''}${view === 'list' ? ' is-list' : ''}`} id="grid">
              {children}
            </div>
          </div>
        </div>
      </div>
      {createPortal(<div className="filter-backdrop" onClick={() => setOpen(false)} />, document.body)}
    </section>
  );
}

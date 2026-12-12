import { useEffect, useRef, useState } from 'react';
import { BRIDAL_FULL, ORN, SAREES, SLOT_LABEL } from '../../data/catalog';
import { useShop } from '../../context/ShopContext';
import { OrnamentCard } from '../cards/OrnamentCard';
import { SareeCard } from '../cards/SareeCard';
import { CloseIcon, SearchIcon } from '../icons';

const FILTERS = [
  ['all', 'All'],
  ['sarees', 'Sarees'],
  ['silk', 'Pure Silk'],
  ['cotton', 'Cotton'],
  ['ornaments', 'Jewellery'],
];

function search(query, filter) {
  const tokens = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const matches = (haystack) => tokens.every((tok) => haystack.toLowerCase().includes(tok));

  const sarees =
    filter === 'ornaments'
      ? []
      : SAREES.filter((s) => {
          if (filter === 'silk' && !s.fabric.toLowerCase().includes('silk')) return false;
          if (filter === 'cotton' && !s.fabric.toLowerCase().includes('cotton')) return false;
          return matches(`${s.name} ${s.fabric} ${s.tone} ${s.blouse} ${s.weave} ${s.worlds.join(' ')}`);
        });

  const ornaments = ['sarees', 'silk', 'cotton'].includes(filter)
    ? []
    : Object.values(ORN)
        .filter((o) => filter !== 'bridal' || Object.values(BRIDAL_FULL).includes(o.id))
        .filter((o) => matches(`${o.name} ${o.slot} ${SLOT_LABEL[o.slot]}`))
        .map((o) => o.id);

  return { sarees, ornaments };
}

export function SearchModal() {
  const { overlay, closeOverlay } = useShop();
  const open = overlay === 'search';
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const inputRef = useRef(null);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  const { sarees, ornaments } = search(query, filter);

  return (
    <div className="modal search-modal" id="searchModal" hidden={!open} role="dialog" aria-modal="true" aria-labelledby="searchModalTitle">
      <div className="modal-box">
        <div className="modal-head">
          <h3 id="searchModalTitle">Search Collection</h3>
          <button className="ibtn modal-close" type="button" aria-label="Close search" onClick={closeOverlay}>
            <CloseIcon />
          </button>
        </div>
        <div className="search-input-wrap">
          <SearchIcon className="search-icon" />
          <input
            ref={inputRef}
            type="search"
            id="searchInput"
            className="search-input"
            placeholder="Search by saree name, fabric, tone, or accessories..."
            autoComplete="off"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <div className="search-chips">
          {FILTERS.map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={`chip${filter === key ? ' is-active' : ''}`}
              aria-pressed={filter === key}
              onClick={() => setFilter(key)}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="search-results" id="searchResults" onClick={(e) => e.target.closest('a') && closeOverlay()}>
          {sarees.length + ornaments.length === 0 ? (
            <div className="search-empty">
              <p style={{ fontSize: 18, fontFamily: 'var(--display)', fontWeight: 600, marginBottom: 6 }}>No matching sarees or jewellery found</p>
              <p style={{ color: 'var(--muted)', fontSize: 13.5 }}>Try searching for "Kanjivaram", "Banarasi", "Kundan", "Gold", or "Emerald".</p>
            </div>
          ) : (
            <>
              {sarees.map((s) => (
                <SareeCard key={s.id} saree={s} />
              ))}
              {ornaments.map((id) => (
                <OrnamentCard key={id} id={id} />
              ))}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

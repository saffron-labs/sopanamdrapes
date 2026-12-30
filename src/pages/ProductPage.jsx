import { useEffect, useState } from 'react';
import { track } from '../lib/track';
import { Link, useSearchParams } from 'react-router-dom';
import { ORN, RULES, SAREES, SHOTS, SLOT_LABEL, WORLDS, lowStock, soldOut, saree as findSaree } from '../data/catalog';
import { useShop } from '../context/ShopContext';
import { setPageContext } from '../context/shopperContext';
import { inr } from '../lib/format';
import { offText } from '../lib/festive';
import { prepareCarry } from '../lib/carry';
import { OrnImg, SareeImg } from '../components/cards/SareeImg';
import { WishButton } from '../components/cards/WishButton';
import { TrustStrip } from '../components/TrustStrip';
import { RatingLine, DeliveryBox, TrustPills } from '../components/trust/PdpTrust';
import { ReviewsSection } from '../components/trust/Reviews';
import { RatingBadge } from '../components/trust/Rating';
import { Footer } from '../components/layout/Footer';
import { NotFoundPage } from './NotFoundPage';
import { waLink } from '../data/site';

/** One line on the weave, by the catalogue's weave key. */
const WEAVE_NOTE = {
  zari: 'A rich zari border and pallu, with fine buttas scattered across the body.',
  temple: 'Classic temple border and a heavy contrast pallu, woven to hold its shape all day.',
  floral: 'Soft printed florals on a fluid drape that falls easily and stays light.',
  sequin: 'Delicate shimmer that catches evening light without feeling heavy.',
  thin: 'A clean, narrow border that keeps the look easy and quietly elegant.',
  kasavu: 'The traditional gold kasavu border on soft ivory, made for festive mornings.',
};

/** What the owner wrote about the saree, else one line on its weave. */
export const sareeAbout = (s) => s.about || WEAVE_NOTE[s.weave] || 'A versatile drape, chosen in Fort Kochi and ready to wear.';

const CARE = (fabric) =>
  /silk|organza|georgette|chiffon/i.test(fabric)
    ? 'Dry clean only. Store folded in muslin, away from direct sunlight, and refold every few months.'
    : 'Gentle hand wash in cold water, or dry clean. Dry in shade and iron on low heat.';

/** Main photo first, then the close-up, pallu, back and weave shots. */
const VIEWS = [[null, 'Full drape'], ...SHOTS];

function Gallery({ s }) {
  const [view, setView] = useState(0);
  const [shot, label] = VIEWS[view];

  return (
    <div className="pdp-gallery">
      <div className="pdp-thumbs" role="tablist" aria-label="Photos of this saree">
        {VIEWS.map(([key, name], i) => (
          <button
            key={name}
            type="button"
            role="tab"
            aria-selected={i === view}
            className="pdp-thumb"
            onClick={() => setView(i)}
          >
            <SareeImg id={s.id} shot={key} alt={`${name} view`} />
          </button>
        ))}
      </div>
      <figure className="pdp-stage">
        <SareeImg key={label} id={s.id} shot={shot} alt={`${s.name} in ${s.tone}, ${label.toLowerCase()} view`} className="pdp-stage-img" />
        <WishButton id={s.id} name={s.name} />
        <figcaption className="pdp-stage-cap">{label}</figcaption>
      </figure>
    </div>
  );
}

function CompleteTheLook({ s }) {
  const ids = Object.values(s.combo || {});
  if (!ids.length) return null;
  const pieces = ids.map((id) => ORN[id]).filter(Boolean);
  const ornTotal = pieces.reduce((sum, o) => sum + o.eff, 0);
  // Same rule as the Styling Room (lookTotals).
  const save = pieces.length >= RULES.bundleMinPieces ? Math.round((ornTotal * RULES.bundlePercent) / 100) : 0;
  const total = s.eff + ornTotal - save;
  const to = `/styling-room.html?style=${s.id}`;

  return (
    <section className="pdp-look" aria-labelledby="pdp-look-h">
      <div className="pdp-look-head">
        <p className="eyebrow">Complete the look</p>
        <h2 id="pdp-look-h">Styled to match</h2>
        <p className="pdp-look-sub">The accessories our stylists pair with this saree.</p>
      </div>
      <ul className="pdp-look-row">
        {pieces.map((o) => (
          <li key={o.id} className="pdp-look-piece">
            <OrnImg id={o.id} alt={o.name} loading="lazy" />
            <span className="pdp-look-slot">{SLOT_LABEL[o.slot]}</span>
            <strong>{o.name}</strong>
            <span className="pdp-pill">{inr(o.eff)}</span>
          </li>
        ))}
      </ul>
      <div className="pdp-look-foot">
        <div className="pdp-look-total">
          <span>Saree + {pieces.length} {pieces.length === 1 ? 'accessory' : 'accessories'}</span>
          <b>{inr(total)}</b>
          {save > 0 && <em>You save {inr(save)} on the jewellery</em>}
        </div>
        <Link className="btn" to={to}>
          Style it in the Styling Room <span aria-hidden="true">→</span>
        </Link>
      </div>
    </section>
  );
}

function Related({ s }) {
  const list = SAREES.filter((x) => x.id !== s.id && x.worlds.some((w) => s.worlds.includes(w))).slice(0, 4);
  if (!list.length) return null;
  return (
    <section className="pdp-related" aria-labelledby="pdp-related-h">
      <h2 id="pdp-related-h">You may also love</h2>
      <div className="pdp-related-grid">
        {list.map((x) => (
          <Link key={x.id} className="pdp-related-card" to={`/saree.html?id=${x.id}`}>
            <span className="pdp-related-art">
              {x.disc > 0 && <span className={`card-badge${x.fest ? ' fest' : ''}`}>{offText(x)}</span>}
              <SareeImg id={x.id} alt={`${x.name}, ${x.tone}`} />
              <RatingBadge id={x.id} className="on-photo" />
            </span>
            <strong>{x.name}</strong>
            <span className="pdp-related-meta">{x.tone}, {x.fabric}</span>
            <span className="pdp-foot">
              <span className="pdp-related-price pdp-pill">
                {x.disc > 0 && <s>{inr(x.mrp)}</s>}
                <b>{inr(x.eff)}</b>
              </span>
              <span className="pdp-go" aria-hidden="true">↗</span>
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}

export function ProductPage() {
  const [params] = useSearchParams();
  const s = findSaree(params.get('id') || '');
  const { addSareeOnly } = useShop();

  useEffect(() => {
    if (!s) return;
    document.title = `${s.name}, ${s.tone} · Sopanam Drapes`;
    window.scrollTo(0, 0);
    track('view_product', { pid: s.id, label: s.name });
    // After App's page effect, which runs later in the same commit and resets the context.
    const t = setTimeout(() => setPageContext({ lead: s.id, set: s.combo }));
    return () => clearTimeout(t);
  }, [s]);

  if (!s) return <NotFoundPage />;

  const worlds = WORLDS.filter((w) => s.worlds.includes(w.key));
  const out = soldOut(s);

  return (
    <main id="mainContent" className="pdp" data-ctx={`saree:${s.id}`}>
      <div className="wrap">
        <div className="subpage-crumbs pdp-crumbs">
          <Link to="/">Home</Link> / <Link to="/occasions.html">Sarees</Link> / <span>{s.name}</span>
        </div>

        <div className="pdp-main">
          <Gallery s={s} />

          <div className="pdp-info">
            {s.fabric && <p className="eyebrow">{s.fabric}</p>}
            <h1 className="pdp-title">{s.name}</h1>
            <p className="pdp-tone">{s.tone}</p>
            <RatingLine id={s.id} />

            <div className="pdp-price">
              <b>{inr(s.eff)}</b>
              {s.disc > 0 && (
                <>
                  <s>{inr(s.mrp)}</s>
                  <span className={`pdp-off${s.fest ? ' fest' : ''}`}>{offText(s)}</span>
                </>
              )}
            </div>
            <p className="pdp-tax">Inclusive of all taxes</p>
            {out ? <p className="pdp-stock">Sold out for now</p> : lowStock(s) && <p className="pdp-stock">Only {s.stock} left in stock</p>}
            <div className="pdp-actions">
              <button className="btn pdp-buy" type="button" disabled={out} onClick={() => addSareeOnly(s.id)}>
                {out ? 'Sold out' : 'Add to bag'}<span className="pdp-bar-price"> · {inr(s.eff)}</span>
              </button>
              <Link
                className="btn ghost pdp-style"
                to={`/styling-room.html?style=${s.id}`}
                onClick={() => prepareCarry(document.querySelector('.pdp-stage-img'))}
              >
                Style this saree <span aria-hidden="true">→</span>
              </Link>
            </div>

            <p className="pdp-lede">{sareeAbout(s)}</p>
            {s.highlights?.length > 0 && (
              <ul className="pdp-points">
                {s.highlights.map((h) => (
                  <li key={h}>{h}</li>
                ))}
              </ul>
            )}

            <DeliveryBox />
            <TrustPills />

            <dl className="pdp-specs">
              {s.fabric && (
                <div>
                  <dt>Fabric</dt>
                  <dd>{s.fabric}</dd>
                </div>
              )}
              {s.tone && (
                <div>
                  <dt>Colour</dt>
                  <dd>{s.tone}</dd>
                </div>
              )}
              <div>
                <dt>Blouse</dt>
                <dd>{s.blouse}</dd>
              </div>
              {worlds.length > 0 && (
                <div>
                  <dt>Wear it for</dt>
                  <dd>
                    {worlds.map((w, i) => (
                      <span key={w.key}>
                        {i > 0 && ', '}
                        {w.name}
                      </span>
                    ))}
                  </dd>
                </div>
              )}
              <div>
                <dt>Product code</dt>
                <dd>{s.id}</dd>
              </div>
            </dl>

            <details className="pdp-fold" open>
              <summary>Care</summary>
              <p>{CARE(s.fabric)}</p>
            </details>
            <details className="pdp-fold">
              <summary>Delivery &amp; returns</summary>
              <p>Insured delivery across India. {RULES.returnWindowDays > 0 ? `Returns within ${RULES.returnWindowDays} days for unworn pieces with tags intact. ` : ''}{RULES.codEnabled ? 'Cash on delivery available.' : ''}{' '}<Link to="/shipping.html">Shipping</Link> · <Link to="/returns.html">Returns</Link></p>
            </details>
            <details className="pdp-fold">
              <summary>Need help choosing?</summary>
              <p>
                Ask Sakhi, our stylist, from the button at the bottom of the page, or{' '}
                <a href={waLink() || undefined} target="_blank" rel="noopener noreferrer">
                  message our Fort Kochi store on WhatsApp
                </a>
                .
              </p>
            </details>
          </div>
        </div>
      </div>

      <TrustStrip compact />

      <div className="wrap">
        <ReviewsSection id={s.id} noun="saree" />
        <CompleteTheLook s={s} />
        <Related s={s} />
        <Footer />
      </div>
    </main>
  );
}

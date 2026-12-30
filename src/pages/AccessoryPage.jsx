import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ORN, RULES, SLOT_LABEL, lowStock, soldOut } from '../data/catalog';
import { useShop } from '../context/ShopContext';
import { setPageContext } from '../context/shopperContext';
import { inr } from '../lib/format';
import { offText } from '../lib/festive';
import { track } from '../lib/track';
import { prepareCarry } from '../lib/carry';
import { CARE, SLOT_NOTE, pairings, related } from '../lib/accessoryInfo';
import { accessoryLink, useOrnPhotos } from '../lib/ornPhotos';
import { OrnImg, SareeImg } from '../components/cards/SareeImg';
import { WishButton } from '../components/cards/WishButton';
import { TrustStrip } from '../components/TrustStrip';
import { RatingLine, DeliveryBox, TrustPills } from '../components/trust/PdpTrust';
import { ReviewsSection } from '../components/trust/Reviews';
import { RatingBadge } from '../components/trust/Rating';
import { Footer } from '../components/layout/Footer';
import { NotFoundPage } from './NotFoundPage';
import { waLink } from '../data/site';

function Gallery({ o }) {
  const views = useOrnPhotos(o);
  const [i, setI] = useState(0);
  const v = views[Math.min(i, views.length - 1)];

  useEffect(() => setI(0), [o.id]);

  return (
    <div className="pdp-gallery orn-gallery">
      <div className="pdp-thumbs" role="tablist" aria-label="Photos of this accessory">
        {views.map((x, n) => (
          <button key={x.key} type="button" role="tab" aria-selected={n === i} className="pdp-thumb" onClick={() => setI(n)}>
            <img className={x.zoom ? 'orn-zoom' : ''} src={x.src} alt={`${x.label} view`} />
          </button>
        ))}
      </div>
      <figure className="pdp-stage orn-stage">
        <img key={v.key} className={`pdp-stage-img${v.zoom ? ' orn-zoom' : ''}`} src={v.src} alt={`${o.name}, ${v.label.toLowerCase()}`} />
        <WishButton id={o.id} name={o.name} />
        <figcaption className="pdp-stage-cap">{v.label}</figcaption>
      </figure>
    </div>
  );
}

function PairWithSaree({ o }) {
  const list = pairings(o.id);
  return (
    <section className="pdp-look" aria-labelledby="orn-pair-h">
      <div className="pdp-look-head">
        <p className="eyebrow">Pair with a saree</p>
        <h2 id="orn-pair-h">See it on a saree</h2>
        <p className="pdp-look-sub">Open the Styling Room with this piece already on. {RULES.bundleMinPieces} or more accessories take {RULES.bundlePercent}% off.</p>
      </div>
      <div className="pdp-related-grid">
        {list.map(({ saree: s, to }) => (
          <Link key={s.id} className="pdp-related-card" to={to}>
            <span className="pdp-related-art">
              <SareeImg id={s.id} alt={`${s.name}, ${s.tone}`} />
            </span>
            <strong>{s.name}</strong>
            <span className="pdp-related-meta">{[s.tone, s.fabric].filter(Boolean).join(', ')}</span>
            <span className="pdp-foot">
              <span className="pdp-related-price pdp-pill"><b>{inr(s.eff)}</b></span>
              <span className="pdp-go" aria-hidden="true">↗</span>
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}

function Related({ o }) {
  const list = related(o.id);
  return (
    <section className="pdp-related" aria-labelledby="orn-related-h">
      <h2 id="orn-related-h">You may also love</h2>
      <div className="pdp-related-grid">
        {list.map((x) => (
          <Link key={x.id} className="pdp-related-card" to={accessoryLink(x.id)}>
            <span className="pdp-related-art orn-related-art">
              {x.mrp > x.eff && <span className={`card-badge${x.fest ? ' fest' : ''}`}>{offText(x)}</span>}
              <OrnImg id={x.id} alt={x.name} loading="lazy" />
              <RatingBadge id={x.id} className="on-photo" />
            </span>
            <strong>{x.name}</strong>
            <span className="pdp-related-meta">{SLOT_LABEL[x.slot]}</span>
            <span className="pdp-foot">
              <span className="pdp-related-price pdp-pill">
                {x.mrp > x.eff && <s>{inr(x.mrp)}</s>}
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

export function AccessoryPage() {
  const [params] = useSearchParams();
  const o = ORN[params.get('id') || ''];
  const { addOrnament } = useShop();

  useEffect(() => {
    if (!o) return;
    document.title = `${o.name} · Sopanam Drapes`;
    window.scrollTo(0, 0);
    track('view_product', { pid: o.id, label: o.name });
    const t = setTimeout(() => setPageContext({}));
    return () => clearTimeout(t);
  }, [o]);

  if (!o) return <NotFoundPage />;

  const off = o.mrp > o.eff ? Math.round((1 - o.eff / o.mrp) * 100) : 0;
  const [first] = pairings(o.id, 1);
  const out = soldOut(o);

  return (
    <main id="mainContent" className="pdp pdp-orn" data-ctx={`orn:${o.id}`}>
      <div className="wrap">
        <div className="subpage-crumbs pdp-crumbs">
          <Link to="/">Home</Link> / <Link to="/accessories.html">Accessories</Link> / <span>{o.name}</span>
        </div>

        <div className="pdp-main">
          <Gallery o={o} />

          <div className="pdp-info">
            <p className="eyebrow">{SLOT_LABEL[o.slot]}</p>
            <h1 className="pdp-title">{o.name}</h1>
            <p className="pdp-tone">Fine accessories, Sopanam Drapes</p>
            <RatingLine id={o.id} />

            <div className="pdp-price">
              <b>{inr(o.eff)}</b>
              {off > 0 && (
                <>
                  <s>{inr(o.mrp)}</s>
                  <span className={`pdp-off${o.fest ? ' fest' : ''}`}>{offText(o)}</span>
                </>
              )}
            </div>
            <p className="pdp-tax">Inclusive of all taxes</p>
            {out ? <p className="pdp-stock">Sold out for now</p> : lowStock(o) && <p className="pdp-stock">Only {o.stock} left in stock</p>}
            <div className="pdp-actions">
              <button className="btn pdp-buy" type="button" disabled={out} onClick={() => addOrnament(o.id)}>
                {out ? 'Sold out' : 'Add to bag'}<span className="pdp-bar-price"> · {inr(o.eff)}</span>
              </button>
              <Link
                className="btn ghost pdp-style"
                to={first.to}
                onClick={() => prepareCarry(document.querySelector('.pdp-stage-img'))}
              >
                Pair with a saree <span aria-hidden="true">→</span>
              </Link>
            </div>

            <p className="pdp-lede">{o.about || SLOT_NOTE[o.slot]}</p>
            <DeliveryBox />
            <TrustPills />

            <dl className="pdp-specs">
              <div>
                <dt>Type</dt>
                <dd>{SLOT_LABEL[o.slot]}</dd>
              </div>
              <div>
                <dt>Styling</dt>
                <dd>{RULES.bundleMinPieces} or more accessories with a saree take {RULES.bundlePercent}% off</dd>
              </div>
              <div>
                <dt>Product code</dt>
                <dd>{o.id}</dd>
              </div>
            </dl>

            <details className="pdp-fold" open>
              <summary>Care</summary>
              <p>{CARE}</p>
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
        <ReviewsSection id={o.id} noun="piece" />
        <PairWithSaree o={o} />
        <Related o={o} />
        <Footer />
      </div>
    </main>
  );
}

import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ORN, RULES, SLOT_LABEL, lowStock, sareeSrc, soldOut } from '../data/catalog';
import { useShop } from '../context/ShopContext';
import { setPageContext } from '../context/shopperContext';
import { inr } from '../lib/format';
import { offText } from '../lib/festive';
import { track } from '../lib/track';
import { prepareCarry } from '../lib/carry';
import { CARE, SLOT_NOTE, pairings } from '../lib/accessoryInfo';
import { useOrnPhotos } from '../lib/ornPhotos';
import { NotFoundPage } from '../pages/NotFoundPage';
import { RatingLine, DeliveryBox, TrustPills } from '../components/trust/PdpTrust';
import { ReviewsSection } from '../components/trust/Reviews';
import { Heart, Ic, usePhoneScreen } from './parts';
import { LogoMark } from '../components/brand/Logo';

export function PhoneAccessory() {
  usePhoneScreen();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const o = ORN[params.get('id') || ''];
  const { addOrnament, toast } = useShop();
  const [slide, setSlide] = useState(0);
  const [more, setMore] = useState(false);
  const rail = useRef(null);

  useEffect(() => {
    if (!o) return;
    document.title = `${o.name} · Sopanam Drapes`;
    window.scrollTo(0, 0);
    track('view_product', { pid: o.id, label: o.name });
    const t = setTimeout(() => setPageContext({}));
    return () => clearTimeout(t);
  }, [o]);

  if (!o) return <NotFoundPage />;
  return <Screen o={o} navigate={navigate} addOrnament={addOrnament} toast={toast} slide={slide} setSlide={setSlide} more={more} setMore={setMore} rail={rail} />;
}

function Screen({ o, navigate, addOrnament, toast, slide, setSlide, more, setMore, rail }) {
  const views = useOrnPhotos(o);
  const off = o.mrp > o.eff ? Math.round((1 - o.eff / o.mrp) * 100) : 0;
  const pairs = pairings(o.id, 6);
  const room = pairs[0].to;
  const desc = o.about || SLOT_NOTE[o.slot];
  const out = soldOut(o);

  const share = async () => {
    const data = { title: o.name, url: location.href };
    try {
      if (navigator.share) await navigator.share(data);
      else {
        await navigator.clipboard.writeText(location.href);
        toast?.('Link copied');
      }
    } catch {
      // cancelled
    }
  };

  return (
    <main id="mainContent" className="ph ph-pdp ph-acc" data-ctx={`orn:${o.id}`}>
      <div className="ph-pdp-img">
        <div className="ph-rail" ref={rail} onScroll={(e) => setSlide(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}>
          {views.map((v) => (
            <img key={v.key} className={`${v.key === 'product' ? 'ph-main-img' : ''}${v.zoom ? ' orn-zoom' : ''}`} src={v.src} alt={`${o.name}, ${v.label.toLowerCase()}`} />
          ))}
        </div>
        <div className="ph-pdp-top">
          <button type="button" className="ph-ib sq" aria-label="Back" onClick={() => (history.length > 1 ? navigate(-1) : navigate('/'))}>
            {Ic.back}
          </button>
          <div>
            <button type="button" className="ph-ib sq" aria-label="Share" onClick={share}>
              {Ic.share}
            </button>
            <span className="ph-ib sq heartwrap">
              <Heart id={o.id} name={o.name} />
            </span>
          </div>
        </div>
        <div className="ph-dots" aria-hidden="true">
          {views.map((v, i) => (
            <i key={v.key} className={i === slide ? 'a' : ''} />
          ))}
        </div>
      </div>

      <section className="ph-sheet">
        <div className="ph-r1">
          <span className="ph-kick">{SLOT_LABEL[o.slot]}</span>
          {out ? <span className="ph-low">Sold out</span> : lowStock(o) ? <span className="ph-low">Only {o.stock} left</span> : off > 0 && <span className="ph-low">{off}% off</span>}
        </div>
        <div className="ph-r2">
          <h1>{o.name}</h1>
          <div className="ph-pr">
            {off > 0 && <s>{inr(o.mrp)}</s>}
            <b>{inr(o.eff)}</b>
            {o.fest && <span className="ph-fest">{offText(o)}</span>}
          </div>
        </div>
        <RatingLine id={o.id} />

        <p className="ph-ds">
          {more ? `${desc} ${CARE} Product code ${o.id}. Insured delivery across India${RULES.returnWindowDays > 0 ? `; returns within ${RULES.returnWindowDays} days for unworn pieces` : ''}.` : desc}{' '}
          <button type="button" onClick={() => setMore((m) => !m)}>
            {more ? 'Show less' : 'Read more'}
          </button>
        </p>

        <DeliveryBox />
        <TrustPills />

        <div className="ph-lab">Pair with a saree</div>
        <div className="ph-pairs">
          {pairs.map(({ saree: s, to }) => (
            <Link key={s.id} to={to} className="ph-pair">
              <img src={sareeSrc(s.id)} alt={`${s.name}, ${s.tone}`} loading="lazy" />
              <span>{s.name}</span>
            </Link>
          ))}
        </div>

        <Link className="ph-sakhi" to={room} onClick={() => prepareCarry(rail.current?.querySelector('.ph-main-img'))}>
          <span className="ph-sakhi-i"><LogoMark /></span>
          <span>
            <b>Try it in the Styling Room</b>
            <small>See this piece on a saree. {RULES.bundleMinPieces} or more take {RULES.bundlePercent}% off</small>
          </span>
          <span aria-hidden="true">→</span>
        </Link>
        <ReviewsSection id={o.id} noun="piece" />
      </section>

      <div className="ph-bar">
        <Link className="ph-ghost" to={room}>
          Pair with a saree
        </Link>
        <button type="button" className="ph-solid" disabled={out} onClick={() => addOrnament(o.id)}>
          {Ic.bag}{out ? 'Sold out' : 'Add to bag'}
        </button>
      </div>
    </main>
  );
}

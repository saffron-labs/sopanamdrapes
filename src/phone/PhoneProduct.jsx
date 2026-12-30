import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { RULES, WORLDS, lowStock, sareeShots, soldOut, saree as findSaree } from '../data/catalog';
import { useShop } from '../context/ShopContext';
import { setPageContext } from '../context/shopperContext';
import { inr } from '../lib/format';
import { offText } from '../lib/festive';
import { track } from '../lib/track';
import { prepareCarry } from '../lib/carry';
import { SareeImg } from '../components/cards/SareeImg';
import { NotFoundPage } from '../pages/NotFoundPage';
import { sareeAbout } from '../pages/ProductPage';
import { RatingLine, DeliveryBox, TrustPills } from '../components/trust/PdpTrust';
import { ReviewsSection } from '../components/trust/Reviews';
import { Heart, Ic, usePhoneScreen } from './parts';
import { LogoMark } from '../components/brand/Logo';

/** Words on the photo's pill, the same as in the Styling Room. */
const WORD = { detail: 'Weave' };

export function PhoneProduct() {
  usePhoneScreen();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const s = findSaree(params.get('id') || '');
  const { addSareeOnly, toast } = useShop();
  const [slide, setSlide] = useState(0);
  const [more, setMore] = useState(false);
  const rail = useRef(null);

  useEffect(() => {
    if (!s) return;
    document.title = `${s.name}, ${s.tone} · Sopanam Drapes`;
    window.scrollTo(0, 0);
    setSlide(0);
    if (rail.current) rail.current.scrollLeft = 0;
    track('view_product', { pid: s.id, label: s.name });
    const t = setTimeout(() => setPageContext({ lead: s.id, set: s.combo }));
    return () => clearTimeout(t);
  }, [s]);

  if (!s) return <NotFoundPage />;

  const views = [[null, 'Full'], ...sareeShots(s.id).map(([k, label]) => [k, WORD[k] || label])];
  const goView = (i) => {
    rail.current?.scrollTo({ left: i * rail.current.clientWidth, behavior: 'smooth' });
    setSlide(i);
  };
  const world = WORLDS.find((w) => s.worlds.includes(w.key));
  const desc = sareeAbout(s);
  const out = soldOut(s);
  const share = async () => {
    const data = { title: s.name, url: location.href };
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
    <main id="mainContent" className="ph ph-pdp" data-ctx={`saree:${s.id}`}>
      <div className="ph-pdp-img">
        <div
          className="ph-rail"
          ref={rail}
          onScroll={(e) => setSlide(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
        >
          {views.map(([key, name]) => (
            <SareeImg key={name} id={s.id} shot={key} alt={`${s.name}, ${name.toLowerCase()} view`} className={key ? '' : 'ph-main-img'} />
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
              <Heart id={s.id} name={s.name} />
            </span>
          </div>
        </div>
        {views.length > 1 && (
          <div className="pr-views" role="group" aria-label="Photo view">
            {views.map(([, name], i) => (
              <button key={name} type="button" aria-pressed={i === slide} onClick={() => goView(i)}>
                {name}
              </button>
            ))}
          </div>
        )}
      </div>

      <section className="ph-sheet">
        <div className="ph-r1">
          <span className="ph-kick">
            {[world?.name, s.fabric].filter(Boolean).join(' · ')}
          </span>
          {out ? <span className="ph-low">Sold out</span> : lowStock(s) && <span className="ph-low">Only {s.stock} left</span>}
        </div>
        <div className="ph-r2">
          <h1>{s.name}</h1>
          <div className="ph-pr">
            {s.disc > 0 && <s>{inr(s.mrp)}</s>}
            <b>{inr(s.eff)}</b>
            {s.fest && <span className="ph-fest">{offText(s)}</span>}
          </div>
        </div>
        <RatingLine id={s.id} />

        <div className="ph-lab">Colour — {s.tone}</div>
        <div className="ph-pills">
          <span className="a">{s.tone}</span>
        </div>
        <div className="ph-lab">Blouse</div>
        <div className="ph-pills">
          <span className="a">{s.blouse}</span>
        </div>

        <p className="ph-ds">
          {more ? `${desc}${s.fabric ? ` Fabric: ${s.fabric}.` : ''} Product code ${s.id}. Insured delivery across India${RULES.returnWindowDays > 0 ? `; returns within ${RULES.returnWindowDays} days for unworn pieces` : ''}.` : desc}{' '}
          <button type="button" onClick={() => setMore((m) => !m)}>
            {more ? 'Show less' : 'Read more'}
          </button>
        </p>

        <DeliveryBox />
        <TrustPills />

        <Link className="ph-sakhi" to={`/styling-room.html?style=${s.id}`} onClick={() => prepareCarry(rail.current?.querySelector('.ph-main-img'))}>
          <span className="ph-sakhi-i"><LogoMark /></span>
          <span>
            <b>Complete the look with Sakhi</b>
            <small>Necklace, bangles and earrings picked for this saree</small>
          </span>
          <span aria-hidden="true">→</span>
        </Link>
        <ReviewsSection id={s.id} noun="saree" />
      </section>

      <div className="ph-bar">
        <Link className="ph-ghost" to={`/styling-room.html?style=${s.id}`} onClick={() => prepareCarry(rail.current?.querySelector('.ph-main-img'))}>
          Try in Styling Room
        </Link>
        <button type="button" className="ph-solid" disabled={out} onClick={() => addSareeOnly(s.id)}>
          {Ic.bag}{out ? 'Sold out' : 'Add to bag'}
        </button>
      </div>
    </main>
  );
}

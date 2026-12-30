import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { HAS_DETAIL, HOUSE_EDITS, SAREES, WORLDS, soldOut } from '../data/catalog';
import { useShop } from '../context/ShopContext';
import { inr } from '../lib/format';
import { scrollToId } from '../lib/scroll';
import { prepareCarry } from '../lib/carry';
import { useInView } from '../lib/motion';
import { useReelDrag } from '../lib/reelDrag';
import { RevealHeading } from '../components/RevealHeading';
import { SareeImg } from '../components/cards/SareeImg';
import { Footer } from '../components/layout/Footer';
import { HouseEditCard } from '../components/collection/HouseEditCard';
import { RoomTeaser } from '../components/room/RoomTeaser';
import { TrustStrip } from '../components/TrustStrip';
import { SITE, builtInSrcSet, homeHero } from '../data/site';
import { Headline } from '../lib/richText';

const CHIPS = [{ key: 'all', name: 'All Drapes' }, ...WORLDS];

function SareePlate({ s }) {
  const { addSareeOnly } = useShop();
  const navigate = useNavigate();
  const artRef = useRef(null);
  const style = () => {
    prepareCarry(artRef.current?.querySelector('img:not(.alt)'));
    navigate(`/styling-room.html?style=${s.id}`);
  };
  const view = () => navigate(`/saree.html?id=${s.id}`);

  return (
    <article className="saree-plate card-a">
      <div
        ref={artRef}
        className="saree-plate-art"
        role="button"
        tabIndex={0}
        aria-label={`View ${s.name}`}
        onClick={(e) => !e.target.closest('button') && view()}
        onKeyDown={(e) => {
          if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            view();
          }
        }}
      >
        {soldOut(s) ? <span className="card-badge out">Sold out</span> : s.disc > 0 && <span className="card-badge">{Math.round((1 - s.eff / s.mrp) * 100)}% off</span>}
        <SareeImg id={s.id} alt={`${s.name}, ${s.tone}, worn by a model`} />
        {HAS_DETAIL.includes(s.id) && <SareeImg id={s.id} shot="detail" alt={`Weave detail of the ${s.name}`} className="alt" />}
      </div>
      <div className="saree-plate-info">
        <h3 className="plate-title">
          <Link to={`/saree.html?id=${s.id}`}>{s.name}</Link>
        </h3>
        <div className="plate-tone">{[s.tone, s.fabric].filter(Boolean).join(', ')}</div>
        <div className="plate-foot">
          <div className="plate-price">
            {s.disc > 0 && <s>{inr(s.mrp)}</s>}
            <b>{inr(s.eff)}</b>
          </div>
          <button className="card-go" type="button" disabled={soldOut(s)} aria-label={soldOut(s) ? undefined : `Add the ${s.name} to your bag`} onClick={() => addSareeOnly(s.id)}>
            {soldOut(s) ? 'Sold out' : <>Add to bag <span aria-hidden="true">+</span></>}
          </button>
        </div>
        <button className="card-style" type="button" onClick={style}>
          Style it
        </button>
      </div>
    </article>
  );
}

function Collection() {
  const [world, setWorld] = useState('all');
  const [showAll, setShowAll] = useState(false);
  const [reelPaused, setReelPaused] = useState(false);
  const reelRef = useReelDrag(world === 'all' && !showAll);

  const reel = world === 'all' && !showAll;
  const list = SAREES.filter((s) => world === 'all' || s.worlds.includes(world));
  const active = WORLDS.find((w) => w.key === world);
  const count = reel ? `${SAREES.length} Sarees` : `${list.length} ${list.length === 1 ? 'Piece' : 'Pieces'}`;

  function pickWorld(key) {
    setWorld(key);
    scrollToId('collection');
  }

  function toggleAll() {
    if (world !== 'all') {
      setWorld('all');
      setShowAll(true);
    } else setShowAll((v) => !v);
  }

  return (
    <section id="collection" className="band-section collection-section">
      <img className="margin-botanical margin-botanical-left" src="img/bg-botanical-branch.png" alt="" aria-hidden="true" width="896" height="1200" loading="lazy" />
      <div className="wrap">
        <div className="collection-header">
          <div className="collection-header-spacer" aria-hidden="true"></div>
          <div className="collection-header-center">
            <p className="eyebrow">{SITE.home.collection.eyebrow}</p>
            <RevealHeading>{SITE.home.collection.title}</RevealHeading>
            <p className="collection-sub">{SITE.home.collection.sub}</p>
          </div>
          <div className="collection-header-right">
            <button className="editorial-link" type="button" onClick={toggleAll}>
              {world === 'all' && showAll ? (
                <>
                  Back to the reel <span aria-hidden="true">↑</span>
                </>
              ) : (
                <>
                  See all as a grid <span aria-hidden="true">→</span>
                </>
              )}
            </button>
            <span className="collection-count">{count}</span>
          </div>
        </div>
        <div className="tab-bar tab-bar-centered" role="group" aria-label="Filter by occasion">
          {CHIPS.map((w) => (
            <button key={w.key} className="tab-btn" type="button" aria-pressed={world === w.key} onClick={() => pickWorld(w.key)}>
              {w.name}
            </button>
          ))}
        </div>
        <div className="worldnote">
          {active && (
            <>
              <strong>{active.name}</strong>
              <span>{active.line}</span>
            </>
          )}
        </div>
        <div className={`collection-grid${reel ? ' is-reel' : ''}`} id="grid">
          {reel ? (
            <>
              <div ref={reelRef} className={`saree-reel${reelPaused ? ' is-paused' : ''}`}>
                <div className="reel-track">
                  <div className="reel-set">
                    {SAREES.map((s) => (
                      <SareePlate key={s.id} s={s} />
                    ))}
                  </div>
                  {/* Second copy only makes the loop seamless: hidden from screen readers and tabbing. */}
                  <div className="reel-set" aria-hidden="true" inert>
                    {SAREES.map((s) => (
                      <SareePlate key={s.id} s={s} />
                    ))}
                  </div>
                </div>
              </div>
              <button className="reel-toggle" type="button" aria-pressed={reelPaused} onClick={() => setReelPaused((v) => !v)}>
                {reelPaused ? 'Play' : 'Pause'} reel
              </button>
            </>
          ) : list.length ? (
            list.map((s) => <SareePlate key={s.id} s={s} />)
          ) : (
            <div className="empty">No sarees in this edit yet.</div>
          )}
        </div>
      </div>
    </section>
  );
}

function Heritage() {
  const [open, setOpen] = useState(false);
  const h = SITE.home.heritage;
  return (
    <section id="heritage" className="heritage-band full-bleed-edge">
      <div className="heritage-split">
        <div className="heritage-photo-col">
          <img src={h.image} alt={h.alt} width="1408" height="1056" loading="lazy" />
        </div>
        <div className="heritage-editorial-col">
          <div className="heritage-editorial-inner">
            <p className="eyebrow">{h.eyebrow}</p>
            <h2>
              <Headline text={h.title} />
            </h2>
            <p className="heritage-prose">{h.text}</p>
            <button className="editorial-link" type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
              {open ? 'Show less ' : 'Know more '}
              <span aria-hidden="true">{open ? '↑' : '→'}</span>
            </button>
            <div className="heritage-pillars heritage-drawer" id="heritageDetails" hidden={!open}>
              {h.pillars.map((p, i) => (
                <div className="pillar-row" key={i}>
                  <span className="pillar-num">{String(i + 1).padStart(2, '0')}</span>
                  <div>
                    <strong>{p.title}</strong>
                    <p>{p.text}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
          <img className="heritage-etching" src="img/bg-heritage-temple.png" alt="" aria-hidden="true" width="1264" height="848" loading="lazy" />
        </div>
      </div>
    </section>
  );
}

/** The hero animation starts once its photo has loaded (or after 1.5s at most). */
function useHeroReady() {
  const ref = useRef(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const img = ref.current;
    if (!img || img.complete) {
      setReady(true);
      return;
    }
    const go = () => setReady(true);
    img.addEventListener('load', go);
    img.addEventListener('error', go);
    const t = setTimeout(go, 1500);
    return () => {
      img.removeEventListener('load', go);
      img.removeEventListener('error', go);
      clearTimeout(t);
    };
  }, []);
  return [ref, ready];
}

export function HomePage() {
  const [heroImg, heroReady] = useHeroReady();
  const hero = homeHero();
  const acc = SITE.home.accessories;
  const [stairsRef, stairsIn] = useInView();
  return (
    <>
      <section className={`banner sd-hero-motion${heroReady ? ' is-ready' : ''}`} id="top" aria-roledescription="carousel" aria-label="Featured collections">
        <div className="slides" id="slides">
          <article className="slide on-dark left is-active">
            <picture>
              <source media="(max-width:860px)" srcSet={hero.imagePhone || hero.image} />
              <img
                ref={heroImg}
                src={hero.image}
                srcSet={builtInSrcSet(hero.image)}
                sizes="100vw"
                width="2048"
                height="1152"
                fetchPriority="high"
                style={hero.focus !== '50% 50%' ? { objectPosition: hero.focus } : undefined}
                alt={hero.alt}
              />
            </picture>
            {/* Seven pleats rise like temple steps to reveal the photo (motion.css). */}
            <div className="sd-pleats" aria-hidden="true">
              {Array.from({ length: 7 }, (_, i) => (
                <i key={i} style={{ '--i': i }} />
              ))}
            </div>
            <div className="banner-copy">
              {hero.eyebrow && <p className="eyebrow">{hero.eyebrow}</p>}
              <h1 className="hl">
                <Headline text={hero.headline} />
              </h1>
              <div className="cta">
                <Link className="btn" to={hero.link}>
                  {hero.button}
                </Link>
                {hero.button2 && (
                  <button className="btn ghost" type="button" onClick={() => scrollToId('worlds')}>
                    {hero.button2}
                  </button>
                )}
              </div>
            </div>
          </article>
        </div>
      </section>

      <main id="mainContent">
        <TrustStrip />
        <section id="worlds" className="band-section worlds-section">
          <img className="margin-botanical margin-botanical-right" src="img/bg-botanical-branch.png" alt="" aria-hidden="true" width="896" height="1200" loading="lazy" />
          <div className="wrap">
            <div className="house-edit-header">
              <div className="house-edit-title-wrap sr-only">
                <h2>The House Edit</h2>
                <div className="house-edit-rule" aria-hidden="true"></div>
              </div>
            </div>
            <div ref={stairsRef} className={`house-edit-grid sd-stairs${stairsIn ? ' is-in' : ''}`} id="worldGrid">
              {HOUSE_EDITS.map((edit, i) => (
                <HouseEditCard key={edit.key} edit={edit} home index={i} />
              ))}
            </div>
          </div>
        </section>

        <section id="ornaments" className="ornaments-banner full-bleed-edge">
          <div className="ornaments-media" aria-hidden="true">
            <img src={acc.image} alt="" width="1408" height="768" loading="lazy" />
          </div>
          <div className="wrap ornaments-banner-inner">
            <div className="ornaments-copy">
              <p className="eyebrow">{acc.eyebrow}</p>
              <h2>{acc.title}</h2>
              <p className="ornaments-sub">{acc.sub}</p>
              <Link className="editorial-link" to="/accessories.html">
                Explore collection <span aria-hidden="true">→</span>
              </Link>
            </div>
          </div>
        </section>

        <Collection />
        <RoomTeaser />
        <Heritage />
        <Footer ownWrap />
      </main>
    </>
  );
}

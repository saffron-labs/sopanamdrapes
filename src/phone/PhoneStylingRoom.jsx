import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { OPTS, ORN, RULES, SAREES, SHOTS, SLOT_LABEL, WORLDS, saree, sareeSrc, ornSrc } from '../data/catalog';
import { setPageContext } from '../context/shopperContext';
import { useShop } from '../context/ShopContext';
import { inr } from '../lib/format';
import { lookSaving, lookTotals } from '../lib/looks';
import { useStyleLooks } from '../lib/liveLooks';
import { glideBox, useCountUp } from '../lib/motion';
import { takeCarry } from '../lib/carry';
import { useBackClose } from '../lib/backClose';
import { isLookSaved, shareLook, toggleSavedLook } from '../lib/savedLooks';
import { SareeImg } from '../components/cards/SareeImg';
import { LogoMark } from '../components/brand/Logo';
import { SAKHI_VERSION, sakhiUrl } from '../components/sakhi/sakhiUrl';
import { TABS, lookFromUrl, roomLooks, sameSel } from '../lib/roomLook';
import { Ic, usePhoneScreen } from './parts';

const VIEWS = [['model', 'Full'], ...SHOTS.filter(([k]) => k !== 'detail')];
const WORLD_CHIPS = [['all', 'All'], ['bridal', 'Bridal'], ['festive', 'Festive'], ['parties', 'Party'], ['everyday', 'Everyday']].filter(
  ([k]) => k === 'all' || WORLDS.some((w) => w.key === k)
);
const TAB_LABEL = { necklace: 'Necklace', bangles: 'Bangles', earrings: 'Earrings', ring: 'Rings', more: 'More' };

const st = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' };
const Close = () => (
  <svg viewBox="0 0 24 24" {...st} aria-hidden="true">
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
);
const Down = () => (
  <svg viewBox="0 0 24 24" {...st} aria-hidden="true">
    <path d="M6 9l6 6 6-6" />
  </svg>
);
const Tick = () => (
  <svg viewBox="0 0 24 24" {...st} aria-hidden="true">
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
);

/** Swipe up or down on an element: calls back with 'up' or 'down'. */
function useSwipe(onSwipe) {
  const start = useRef(null);
  return {
    onPointerDown: (e) => (start.current = e.clientY),
    onPointerUp: (e) => {
      if (start.current == null) return;
      const dy = e.clientY - start.current;
      start.current = null;
      if (Math.abs(dy) > 24) onSwipe(dy < 0 ? 'up' : 'down');
    },
    onPointerCancel: () => (start.current = null),
  };
}

/** The Styling Room as an app screen on phones: photo on top, one pull-up tray, one buy bar. */
export function PhoneStylingRoom() {
  usePhoneScreen();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { toast, addLook, reloadBag, afterAdd } = useShop();
  const [, savedTick] = useState(0);
  const styleLooks = useStyleLooks();

  const [{ cur, sel }, setLook] = useState(() => lookFromUrl(params));
  const [tab, setTab] = useState('looks');
  const [up, setUp] = useState(false);
  const [slide, setSlide] = useState(0);
  const [zoom, setZoom] = useState(null);
  const [sheet, setSheet] = useState(params.get('sakhi') === '1' ? 'sakhi' : null);
  const [sakhiLoaded, setSakhiLoaded] = useState(params.get('sakhi') === '1');
  const [world, setWorld] = useState('all');
  const [menu, setMenu] = useState(false);

  const railRef = useRef(null);
  const frameRef = useRef(null);
  const gridRef = useRef(null);
  const lastTap = useRef(0);

  const s = saree(cur) || SAREES[0];
  const t = lookTotals(s, sel);
  const saving = lookSaving(s, t);
  const [shownTotal] = useCountUp(t.total);
  const looks = roomLooks(s, styleLooks);
  const n = t.ids.length + 1;
  const saved = isLookSaved(s.id, sel);
  // Back puts an open sheet or menu away before it leaves the room.
  useBackClose(!!sheet || menu, () => (setSheet(null), setMenu(false)));
  const tabDef = TABS.find(([k]) => k === tab);

  useEffect(() => {
    document.title = 'Styling Room · Sopanam Drapes';
    document.body.classList.add('ph-room-on');
    return () => document.body.classList.remove('ph-room-on');
  }, []);

  // Arriving from a saree card or product page: its photo glides onto the stage.
  useLayoutEffect(() => {
    const c = takeCarry();
    const target = railRef.current?.querySelector('img');
    if (!c || !target) return;
    const to = target.getBoundingClientRect();
    if (to.width) glideBox(c.src, c.rect, to);
  }, []);

  // A new ?style= link restyles the room.
  const styleParam = params.get('style');
  const selParam = params.get('sel');
  useEffect(() => {
    if (!styleParam) return;
    setLook(lookFromUrl(new URLSearchParams({ style: styleParam, ...(selParam !== null ? { sel: selParam } : {}) })));
  }, [styleParam, selParam]);

  const goView = useCallback((v) => {
    const i = Math.max(0, VIEWS.findIndex(([k]) => k === v));
    const rail = railRef.current;
    if (rail) rail.scrollTo({ left: i * rail.clientWidth, behavior: 'smooth' });
    setSlide(i);
  }, []);

  // A new saree starts on its full view, unzoomed.
  const [shownSaree, setShownSaree] = useState(cur);
  if (shownSaree !== cur) {
    setShownSaree(cur);
    setZoom(null);
    setSlide(0);
  }
  useEffect(() => {
    if (railRef.current) railRef.current.scrollLeft = 0;
  }, [cur]);

  useEffect(() => {
    if (gridRef.current) gridRef.current.scrollTop = 0;
  }, [tab]);

  function pickSaree(id) {
    setSheet(null);
    setLook({ cur: id, sel: { ...saree(id).combo } });
  }

  function toggleOrn(slot, id) {
    setLook((l) => {
      const next = { ...l.sel };
      if (next[slot] === id) delete next[slot];
      else next[slot] = id;
      return { ...l, sel: next };
    });
  }

  function removeOrn(id) {
    setLook((l) => {
      const next = { ...l.sel };
      Object.keys(next).forEach((k) => next[k] === id && delete next[k]);
      return { ...l, sel: next };
    });
  }

  function chooseTab(k) {
    setTab(k);
    if (k !== 'looks') setUp(true);
  }

  function openSakhi() {
    setMenu(false);
    setSakhiLoaded(true);
    setSheet('sakhi');
  }

  function saveLook() {
    setMenu(false);
    const now = toggleSavedLook(s, sel);
    savedTick((n) => n + 1);
    toast(now ? 'Look saved. It is in Account, under Saved looks' : 'Look removed from your saved looks');
  }

  function onPhotoTap(e) {
    if (up) {
      setUp(false);
      return;
    }
    const now = Date.now();
    if (now - lastTap.current < 300) {
      const r = e.currentTarget.getBoundingClientRect();
      setZoom((z) => (z ? null : `${((e.clientX - r.left) / r.width) * 100}% ${((e.clientY - r.top) / r.height) * 100}%`));
      lastTap.current = 0;
    } else lastTap.current = now;
  }

  const traySwipe = useSwipe((dir) => setUp(dir === 'up'));
  const sheetSwipe = useSwipe((dir) => dir === 'down' && setSheet(null));

  // Tell Sakhi (and the shopper context) what is on the stage.
  const view = VIEWS[slide]?.[0] || 'model';
  const stageKey = JSON.stringify({ sid: cur, sel: { ...sel }, view, total: t.total });
  const tellSakhi = useCallback(() => {
    const stage = JSON.parse(stageKey);
    const text = `${s.name}, ${s.tone}, ${s.fabric}, ${inr(s.eff)}; accessories: ${t.ids.map((id) => ORN[id].name).join(', ') || 'none'}; look total ${inr(t.total)}`;
    try {
      frameRef.current?.contentWindow?.postMessage({ type: 'sd-stage', text, stage: { ...stage, save: t.save } }, location.origin);
    } catch {
      // frame not ready
    }
  }, [stageKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    tellSakhi();
    setPageContext({ stage: JSON.parse(stageKey) });
  }, [stageKey, tellSakhi]);

  // The app's Sakhi buttons open her sheet here.
  useEffect(() => {
    addEventListener('sd-open-sakhi', openSakhi);
    return () => removeEventListener('sd-open-sakhi', openSakhi);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Sakhi styles the room from inside her frame.
  useEffect(() => {
    function onMessage(e) {
      if (e.origin !== location.origin || !e.data) return;
      const d = e.data;
      if (d.type === 'sd-look' && saree(d.sid)) {
        setLook({ cur: d.sid, sel: { ...(d.sel || {}) } });
        goView('model');
      }
      if (d.type === 'sd-act') {
        const a = d.act || {};
        setLook((l) => {
          let next = { ...l, sel: { ...l.sel } };
          if (a.saree && saree(a.saree) && a.saree !== l.cur) next = { cur: a.saree, sel: { ...saree(a.saree).combo } };
          if (a.sel) next.sel = { ...a.sel };
          if (a.set) Object.keys(a.set).forEach((k) => ORN[a.set[k]]?.slot === k && (next.sel[k] = a.set[k]));
          if (Array.isArray(a.remove)) a.remove.forEach((k) => delete next.sel[k]);
          return next;
        });
        if (a.view && a.view !== 'look') goView(a.view);
      }
      if (d.type === 'sd-view') {
        setLook((l) => (saree(d.sid) && d.sid !== l.cur ? { cur: d.sid, sel: { ...(d.sel || saree(d.sid).combo) } } : l));
        if (d.view && d.view !== 'look') goView(d.view);
      }
      if (d.type === 'sd-added') {
        reloadBag();
        afterAdd('Look added to your bag');
      }
      if (d.type === 'sd-close') setSheet(null);
    }
    addEventListener('message', onMessage);
    return () => removeEventListener('message', onMessage);
  }, [reloadBag, afterAdd, goView]);

  // Escape closes whatever sheet or menu is open.
  useEffect(() => {
    if (!sheet && !menu) return;
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      setSheet(null);
      setMenu(false);
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [sheet, menu]);

  const add = () => addLook(cur, sel);
  const theme = document.documentElement.dataset.theme;
  const sarees = world === 'all' ? SAREES : SAREES.filter((x) => x.worlds.includes(world));

  return (
    <main id="mainContent" className={`ph-studio${up ? ' is-up' : ''}`}>
      <h1 className="sr-only">Styling Room</h1>

      <div className="pr-stage">
        <div
          className="pr-rail"
          ref={railRef}
          onScroll={(e) => {
            const i = Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth);
            if (i !== slide) {
              setSlide(i);
              setZoom(null);
            }
          }}
        >
          {VIEWS.map(([k, label], i) => (
            <div key={`${s.id}|${k}`} className="pr-shot" onClick={onPhotoTap}>
              <img
                src={sareeSrc(s.id, k === 'model' ? undefined : k)}
                alt={`${s.name}, ${s.tone}: ${label === 'Full' ? 'worn by a model' : label}`}
                width="1600"
                height="2000"
                loading={i ? 'lazy' : 'eager'}
                style={zoom && i === slide ? { transform: 'scale(2.2)', transformOrigin: zoom } : undefined}
              />
            </div>
          ))}
        </div>

        <div className="pr-top">
          <button type="button" className="pr-ib" aria-label="Back" onClick={() => (history.length > 1 ? navigate(-1) : navigate('/'))}>
            {Ic.back}
          </button>
          <span className="pr-title" aria-hidden="true">
            Styling Room
          </span>
          <div className="pr-menu-wrap">
            <button type="button" className={`pr-ib${saved ? ' on' : ''}`} aria-label="Save or share this look" aria-expanded={menu} onClick={() => setMenu((m) => !m)}>
              {Ic.heart}
            </button>
            {menu && (
              <div className="pr-menu" role="menu">
                <button type="button" role="menuitem" onClick={saveLook}>
                  {saved ? 'Remove from saved' : 'Save look'}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenu(false);
                    shareLook(s, sel);
                  }}
                >
                  Share look on WhatsApp
                </button>
              </div>
            )}
          </div>
        </div>

        <button type="button" className="pr-sakhi" onClick={openSakhi}>
          <span className="pr-sakhi-i">
            <LogoMark />
          </span>
          Ask Sakhi
        </button>
        <div className="pr-views" role="group" aria-label="Photo view">
          {VIEWS.map(([k, label], i) => (
            <button key={k} type="button" aria-pressed={i === slide} onClick={() => goView(k)}>
              {label}
            </button>
          ))}
        </div>
      </div>

      <section className="pr-tray" aria-label="Style this saree">
        <div className="pr-grab" {...traySwipe}>
          <button type="button" aria-label={up ? 'Show the photo larger' : 'Pull the tray up'} onClick={() => setUp((u) => !u)}>
            <i />
          </button>
        </div>
        <div className="pr-saree">
          <SareeImg id={s.id} alt="" />
          <span>
            <b>{s.name}</b>
            <small>
              {s.tone} · <b>{inr(s.eff)}</b>
              {s.disc > 0 && <s>{inr(s.mrp)}</s>}
            </small>
          </span>
          <button type="button" className="pr-change" onClick={() => setSheet('saree')}>
            Change
          </button>
        </div>
        <div className="pr-tabs" role="tablist" aria-label="Looks and accessories">
          <button type="button" role="tab" aria-selected={tab === 'looks'} onClick={() => chooseTab('looks')}>
            Looks
          </button>
          {TABS.map(([k, , keys]) => {
            const count = keys.filter((x) => sel[x]).length;
            return (
              <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => chooseTab(k)}>
                {TAB_LABEL[k]}
                {count > 0 && <i>{count}</i>}
              </button>
            );
          })}
        </div>

        <div className="pr-body" ref={gridRef} role="tabpanel">
          {tab === 'looks' ? (
            <div className="pr-looks">
              {looks.map(([k, name, desc, lookSel, photo]) => {
                const x = lookTotals(s, lookSel);
                const on = sameSel(lookSel, sel);
                return (
                  <button key={k} type="button" className="pr-look" aria-pressed={on} onClick={() => setLook((l) => ({ ...l, sel: { ...lookSel } }))}>
                    <span className="pr-look-art">
                      {photo ? <img src={photo} alt="" loading="lazy" /> : x.ids[0] ? <img src={ornSrc(x.ids[0])} alt="" loading="lazy" /> : <SareeImg id={s.id} alt="" />}
                    </span>
                    <span>
                      <b>{name.replace(' pairing', '')}</b>
                      <small>{x.ids.length === 1 ? desc : `${x.ids.length + 1} pieces`}</small>
                      <em>{inr(x.total)}</em>
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <>
              <div className="pr-sub">
                <b>{tab === 'more' ? 'Anklets, bracelets, waistbands' : TAB_LABEL[tab]}</b>
                <small>{t.ids.length >= RULES.bundleMinPieces ? `${RULES.bundlePercent}% off applied` : `${RULES.bundleMinPieces}+ accessories: ${RULES.bundlePercent}% off`}</small>
              </div>
              <div className="pr-grid">
                {tabDef[2].flatMap((slot) =>
                  OPTS[slot].map((id) => {
                    const o = ORN[id];
                    const on = sel[slot] === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        className="pr-orn"
                        aria-pressed={on}
                        aria-label={`${on ? 'Remove' : 'Add'} ${o.name}, ${inr(o.eff)}`}
                        onClick={() => toggleOrn(slot, id)}
                      >
                        <span className="pr-orn-img">
                          <img src={ornSrc(id)} alt="" loading="lazy" />
                          <i aria-hidden="true">{on ? <Tick /> : '+'}</i>
                          {tab === 'more' && <em>{SLOT_LABEL[slot]}</em>}
                        </span>
                        <span className="pr-orn-name">{o.name}</span>
                        <span className="pr-orn-price">
                          {inr(o.eff)}
                          {o.eff < o.mrp && <s>{inr(o.mrp)}</s>}
                          {on && <em>In your look</em>}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </>
          )}
          <div className="pr-inlook">
            <span>In your look</span>
            {t.ids.map((id) => (
              <button key={id} type="button" aria-label={`Remove ${ORN[id].name}`} onClick={() => removeOrn(id)}>
                <img src={ornSrc(id)} alt="" />
                <i aria-hidden="true">×</i>
              </button>
            ))}
            {!t.ids.length && <small>Saree only. Add a piece or pick a look.</small>}
          </div>
        </div>
      </section>

      <div className="pr-bar">
        <div aria-live="polite">
          <b>{inr(shownTotal)}</b>
          <small>
            {n} {n === 1 ? 'piece' : 'pieces'}
            {saving > 0 && <> · you save {inr(saving)}</>}
          </small>
        </div>
        <button type="button" onClick={add}>
          Add look to bag
        </button>
      </div>

      {menu && <div className="pr-scrim clear" onClick={() => setMenu(false)} />}

      <div className="pr-scrim" hidden={sheet !== 'saree'} onClick={() => setSheet(null)} />
      <section className="pr-sheet pr-sheet-saree" hidden={sheet !== 'saree'} role="dialog" aria-modal="true" aria-labelledby="prSareeH">
        <div className="pr-grab" {...sheetSwipe}>
          <i />
        </div>
        <div className="pr-sheet-h">
          <h2 id="prSareeH">Choose a saree</h2>
          <button type="button" className="pr-x" aria-label="Close" onClick={() => setSheet(null)}>
            <Close />
          </button>
        </div>
        <div className="pr-chips">
          {WORLD_CHIPS.map(([k, label]) => (
            <button key={k} type="button" aria-pressed={world === k} onClick={() => setWorld(k)}>
              {label}
            </button>
          ))}
        </div>
        <div className="pr-sarees">
          {sarees.map((x) => (
            <button key={x.id} type="button" className="pr-sopt" aria-current={x.id === s.id} onClick={() => pickSaree(x.id)}>
              <span className="pr-sopt-img">
                <img src={sareeSrc(x.id)} alt="" loading="lazy" />
                {x.id === s.id && <em>Styling now</em>}
              </span>
              <b>{x.name.replace(' Saree', '')}</b>
              <small>
                {x.tone} · {inr(x.eff)}
              </small>
            </button>
          ))}
        </div>
      </section>

      <div className="pr-scrim light" hidden={sheet !== 'sakhi'} onClick={() => setSheet(null)} />
      <section className="pr-sheet pr-sheet-sakhi" hidden={sheet !== 'sakhi'} role="dialog" aria-modal="true" aria-labelledby="prSakhiH">
        <div className="pr-grab" {...sheetSwipe}>
          <i />
        </div>
        <div className="pr-sheet-h">
          <span className="pr-sakhi-i big">
            <LogoMark />
          </span>
          <div>
            <h2 id="prSakhiH">Sakhi</h2>
            <small>Your stylist, looking at this saree</small>
          </div>
          <button type="button" className="pr-x" aria-label="Close Sakhi" onClick={() => setSheet(null)}>
            <Down />
          </button>
        </div>
        {sakhiLoaded && (
          <iframe ref={frameRef} title="Sakhi, your stylist" src={sakhiUrl({ embed: 1, room: 1, from: 'styling-room', v: SAKHI_VERSION, theme })} onLoad={tellSakhi} />
        )}
      </section>
    </main>
  );
}

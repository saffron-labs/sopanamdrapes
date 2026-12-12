import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'react-router-dom';
import { BRIDAL_FULL, OPTS, ORN, SAREES, SHOTS, SLOT_LABEL, saree } from '../data/catalog';
import { setPageContext } from '../context/shopperContext';
import { useShop } from '../context/ShopContext';
import { inr } from '../lib/format';
import { lookSaving, lookTotals } from '../lib/looks';
import { useStyleLooks } from '../lib/liveLooks';
import { flyImage, glideBox, useCountUp } from '../lib/motion';
import { takeCarry } from '../lib/carry';
import { prefersReducedMotion } from '../lib/scroll';
import { SareeImg } from '../components/cards/SareeImg';
import { SAKHI_VERSION, sakhiUrl } from '../components/sakhi/sakhiUrl';

const TABS = [
  ['necklace', 'Necklaces', ['necklace']],
  ['bangles', 'Bangles', ['bangles']],
  ['earrings', 'Earrings', ['earrings']],
  ['ring', 'Rings', ['ring']],
  ['more', 'More', ['anklet', 'bracelet', 'waistband']],
];

const TAB_ICONS = {
  necklace: (
    <>
      <path d="M5 4c0 6 3 10 7 10s7-4 7-10" />
      <path d="M12 14v2.5" />
      <path d="M12 16.5l2 2.2-2 2.3-2-2.3z" />
    </>
  ),
  bangles: (
    <>
      <ellipse cx="9.5" cy="12" rx="5.5" ry="7" />
      <ellipse cx="14.5" cy="12" rx="5.5" ry="7" />
    </>
  ),
  earrings: (
    <>
      <path d="M8 3.5a2.5 2.5 0 1 1 0 5" />
      <path d="M8 8.5v2" />
      <path d="M8 10.5c-2 2.5-3 4.3-3 6a3 3 0 0 0 6 0c0-1.7-1-3.5-3-6z" />
      <path d="M17 5.5v3" />
      <circle cx="17" cy="11" r="2.5" />
    </>
  ),
  ring: (
    <>
      <circle cx="12" cy="15" r="5.5" />
      <path d="M9.5 6.5h5l1.5 2-4 3-4-3z" />
    </>
  ),
  more: <path d="M12 4l1.8 5.2L19 11l-5.2 1.8L12 18l-1.8-5.2L5 11l5.2-1.8z" />,
};

const VIEW_ICONS = {
  model: (
    <>
      <circle cx="12" cy="7" r="3" />
      <path d="M6 21v-3a6 6 0 0 1 12 0v3" />
    </>
  ),
  close: (
    <>
      <path d="M4 8V5h3M20 8V5h-3M4 16v3h3M20 16v3h-3" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  back: (
    <>
      <path d="M9 14l-4-4 4-4" />
      <path d="M5 10h9a5 5 0 0 1 0 10h-3" />
    </>
  ),
  pallu: (
    <>
      <path d="M6 4h12v13l-3 3-3-3-3 3-3-3z" />
      <path d="M6 9h12" />
    </>
  ),
  detail: <path d="M4 8h16M4 12h16M4 16h16M8 4v16M12 4v16M16 4v16" />,
  look: (
    <>
      <path d="M5.5 8.5h13l-1 11h-11z" />
      <path d="M9 8.5V7a3 3 0 016 0v1.5" />
    </>
  ),
};

const Icon = ({ children, className }) => (
  <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
    {children}
  </svg>
);

const Check = () => (
  <span className="room-check" aria-hidden="true">
    <svg viewBox="0 0 16 16">
      <path d="M3.5 8.5l3 3 6-7" />
    </svg>
  </span>
);

const sameSel = (a, b) => {
  const norm = (o) => JSON.stringify(Object.entries(o || {}).filter(([, v]) => v).sort());
  return norm(a) === norm(b);
};

/** Starting look from the URL: ?style=SA00002&sel=OR00003,OR00005 */
function lookFromUrl(params) {
  const style = params.get('style');
  const s = saree(style) || SAREES[0];
  let sel = { ...s.combo };
  const selParam = params.get('sel');
  if (style && saree(style) && selParam !== null) {
    sel = {};
    selParam.split(',').forEach((id) => {
      if (ORN[id]) sel[ORN[id].slot] = id;
    });
  }
  return { cur: s.id, sel };
}

const isPhone = () => innerWidth <= 980;

export function StylingRoomPage() {
  const [params] = useSearchParams();
  const { wish, toggleWish, lead, openLead, addLook, reloadBag, afterAdd } = useShop();
  const styleLooks = useStyleLooks();

  const [{ cur, sel }, setLook] = useState(() => lookFromUrl(params));
  const [view, setViewState] = useState('model');
  /** Photo on the stage. "Your look" lays the board over the last photo. */
  const [photo, setPhoto] = useState('model');
  const setView = useCallback((v) => {
    const valid = v === 'model' || v === 'look' || SHOTS.some(([k]) => k === v) ? v : 'model';
    setViewState(valid);
    if (valid !== 'look') setPhoto(valid);
  }, []);
  const [zoom, setZoom] = useState(false);
  const [pickOpen, setPickOpen] = useState(false);
  const [slotGroup, setSlotGroup] = useState('necklace');
  const [tab, setTab] = useState(params.get('sakhi') === '1' ? 'sakhi' : 'browse');
  const [sakhiLoaded, setSakhiLoaded] = useState(params.get('sakhi') === '1');
  const [fullscreen, setFullscreen] = useState(false);
  const [mbarVisible, setMbarVisible] = useState(false);

  const stageRef = useRef(null);
  const builderRef = useRef(null);
  const sakhiPaneRef = useRef(null);
  const frameRef = useRef(null);
  const slotsRef = useRef(null);

  const s = saree(cur) || SAREES[0];
  const t = lookTotals(s, sel);
  const saving = lookSaving(s, t);
  const [shownTotal, totalTick] = useCountUp(t.total);

  useLayoutEffect(() => {
    const fly = pendingFly.current;
    pendingFly.current = null;
    if (fly) flyImage(fly.src, fly.rect, document.querySelector(`#lookList li[data-orn="${fly.id}"] img`));
  }, [sel]);
  const tabDef = TABS.find(([k]) => k === slotGroup) || TABS[0];
  const slotOf = (id) => Object.keys(sel).find((k) => sel[k] === id);

  // Arriving from a saree card: its photo glides onto the stage.
  useLayoutEffect(() => {
    const c = takeCarry();
    const builder = builderRef.current;
    const target = document.getElementById('stageArt');
    if (!c || !builder || !target) return;
    window.scrollTo(0, 0);
    const to = target.getBoundingClientRect();
    if (!to.width || to.top > innerHeight) return;
    builder.classList.add('sd-carrying');
    glideBox(c.src, c.rect, to).then(() => builder.classList.remove('sd-carrying'));
  }, []);

  // A new ?style= link (e.g. from search or the bag) restyles the room.
  const styleParam = params.get('style');
  const selParam = params.get('sel');
  useEffect(() => {
    if (!styleParam) return;
    setLook(lookFromUrl(new URLSearchParams({ style: styleParam, ...(selParam !== null ? { sel: selParam } : {}) })));
    setView('model');
  }, [styleParam, selParam, setView]);

  const scrollToStage = useCallback(() => {
    if (isPhone()) stageRef.current?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
  }, []);

  function pick(id) {
    setPickOpen(false);
    setLook({ cur: id, sel: { ...saree(id).combo } });
    setView('model');
  }

  /** An ornament just added from the strip: flies into "Your look" once it renders. */
  const pendingFly = useRef(null);

  function toggleOrn(slot, id, e) {
    if (sel[slot] !== id && e) {
      const img = e.currentTarget.querySelector('.so-img img');
      if (img) pendingFly.current = { id, src: img.currentSrc || img.src, rect: img.getBoundingClientRect() };
    }
    setLook((l) => {
      const next = { ...l.sel };
      if (next[slot] === id) delete next[slot];
      else next[slot] = id;
      return { ...l, sel: next };
    });
  }

  function clearSlot(slot) {
    setLook((l) => {
      const next = { ...l.sel };
      delete next[slot];
      return { ...l, sel: next };
    });
  }

  function saveLook() {
    const added = toggleWish(s.id);
    if (added && !lead) openLead('send');
  }

  function openSakhiTab() {
    setTab('sakhi');
    setSakhiLoaded(true);
  }

  const shotKeys = SHOTS.map(([k]) => k);
  const activeView = view;
  const shot = photo;
  const shotLabel = SHOTS.find(([k]) => k === shot)?.[1];

  // Zoom resets when the photo changes.
  useEffect(() => setZoom(false), [cur, shot, activeView]);

  // Warm the other shots of this saree.
  useEffect(() => {
    shotKeys.forEach((k) => {
      const im = new Image();
      im.src = `img/${cur}-${k}.jpg`;
    });
  }, [cur]); // eslint-disable-line react-hooks/exhaustive-deps

  // A new ornament type scrolls its strip back to the start.
  useEffect(() => {
    if (slotsRef.current) slotsRef.current.scrollLeft = 0;
  }, [slotGroup]);

  // Fullscreen
  useEffect(() => {
    const sync = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);
  function toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen();
    else stageRef.current?.requestFullscreen?.().catch(() => {});
  }

  // Phone action bar: only while the room is on screen.
  useEffect(() => {
    if (!('IntersectionObserver' in window)) {
      setMbarVisible(true);
      return;
    }
    const io = new IntersectionObserver(([e]) => setMbarVisible(e.isIntersecting), { rootMargin: '-20% 0px -20% 0px' });
    io.observe(builderRef.current);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    document.body.classList.toggle('has-mbar', mbarVisible);
    return () => document.body.classList.remove('has-mbar');
  }, [mbarVisible]);

  // Tell Sakhi (and the launcher) what is on the stage.
  const stage = { sid: cur, sel: { ...sel }, view: activeView, total: t.total };
  const stageKey = JSON.stringify(stage);
  const tellSakhi = useCallback(() => {
    const st = JSON.parse(stageKey);
    const text = `${s.name}, ${s.tone}, ${s.fabric}, ${inr(s.eff)}; accessories: ${t.ids.map((id) => ORN[id].name).join(', ') || 'none'}; look total ${inr(t.total)}`;
    try {
      frameRef.current?.contentWindow?.postMessage({ type: 'sd-stage', text, stage: { ...st, save: t.save } }, location.origin);
    } catch {
      // frame not ready
    }
  }, [stageKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    tellSakhi();
    setPageContext({ stage: JSON.parse(stageKey) });
  }, [stageKey, tellSakhi]);

  // "Ask Sakhi" launcher, and ?sakhi=1 on phones
  useEffect(() => {
    const onOpen = () => {
      openSakhiTab();
      if (isPhone()) sakhiPaneRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    addEventListener('sd-open-sakhi', onOpen);
    if (params.get('sakhi') === '1' && isPhone()) setTimeout(() => document.querySelector('.studio-tabs')?.scrollIntoView({ block: 'start' }), 300);
    return () => removeEventListener('sd-open-sakhi', onOpen);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Sakhi styles the room from inside her iframe.
  useEffect(() => {
    function onMessage(e) {
      if (e.origin !== location.origin || !e.data) return;
      const d = e.data;
      if (d.type === 'sd-look' && saree(d.sid)) {
        setLook({ cur: d.sid, sel: { ...(d.sel || {}) } });
        setView('model');
        setPickOpen(false);
        scrollToStage();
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
        if (a.view) setView(a.view);
        if (a.view || a.saree) scrollToStage();
      }
      if (d.type === 'sd-view') {
        setLook((l) => (saree(d.sid) && d.sid !== l.cur ? { cur: d.sid, sel: { ...(d.sel || saree(d.sid).combo) } } : l));
        setView(d.view || 'model');
        scrollToStage();
      }
      if (d.type === 'sd-added') {
        reloadBag();
        afterAdd('Look added to your bag');
      }
    }
    addEventListener('message', onMessage);
    return () => removeEventListener('message', onMessage);
  }, [reloadBag, afterAdd, scrollToStage, setView]);

  const add = () => addLook(cur, sel);
  const theme = document.documentElement.dataset.theme;
  // Built-in looks; anything the owner set in the admin for this saree replaces that look's accessories and/or photo.
  const looks = [
    ['default', 'Classic pairing', 'Chosen for this saree', s.combo],
    ['light', 'Light touch', 'Earrings only', { earrings: s.combo.earrings || 'OR00009' }],
    ['bridal', 'Full bridal', 'Necklace to waistband', BRIDAL_FULL],
  ].map(([k, name, desc, builtIn]) => {
    const set = styleLooks[s.id]?.[k];
    const picked = {};
    (set?.ornaments || []).forEach((id) => ORN[id] && (picked[ORN[id].slot] = id));
    return [k, name, desc, Object.keys(picked).length ? picked : builtIn, set?.photo];
  });
  const n = t.ids.length + 1;

  return (
    <main id="mainContent" className="room-page">
      <section id="builder" ref={builderRef} className={`studio${tab === 'sakhi' ? ' is-sakhi' : ''}`} aria-labelledby="roomTitle">
        <div className="studio-amb" id="studioAmb" aria-hidden="true" style={{ backgroundImage: `url(img/${s.id}.jpg)` }}></div>
        <div className="studio-in">
          <aside className="studio-side" aria-label="Build your look">
            <div className="studio-head">
              <p className="studio-k">
                <Icon>
                  <path d="M12 3l1.9 5.6L19.5 10l-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.4z" />
                  <path d="M19 15.5l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z" />
                </Icon>
                Sopanam
              </p>
              <h1 id="roomTitle">Styling Room</h1>
              <p className="studio-tag">See it. Style it. Make it yours.</p>
            </div>

            <div className="studio-step">
              <h2>1. Choose a saree</h2>
              <div id="picker">
                <button className="studio-saree" type="button" aria-expanded={pickOpen} onClick={() => setPickOpen((v) => !v)}>
                  <SareeImg id={s.id} />
                  <span>
                    <b>{s.name}</b>
                    <i>{s.tone}</i>
                    <em>
                      {inr(s.eff)}
                      {s.disc > 0 && (
                        <>
                          {' '}
                          <s>{inr(s.mrp)}</s>
                        </>
                      )}
                    </em>
                  </span>
                  <Icon className="chev">
                    <path d="M9 6l6 6-6 6" />
                  </Icon>
                </button>
                <div className="studio-saree-list" hidden={!pickOpen}>
                  {SAREES.filter((x) => x.id !== s.id).map((x) => (
                    <button key={x.id} className="studio-saree-opt" type="button" onClick={() => pick(x.id)}>
                      <SareeImg id={x.id} />
                      <span>
                        <b>{x.name}</b>
                        <i>{x.tone}</i>
                      </span>
                      <em>{inr(x.eff)}</em>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="studio-step">
              <h2>2. Add accessories</h2>
              <div className="studio-chips" id="slotTabs" role="group" aria-label="Accessory type">
                {TABS.map(([k, label, keys]) => {
                  const count = keys.filter((x) => sel[x]).length;
                  return (
                    <button key={k} className="studio-chip" type="button" aria-pressed={k === slotGroup} onClick={() => setSlotGroup(k)}>
                      <Icon>{TAB_ICONS[k]}</Icon>
                      {label}
                      {count > 0 && <i>{count}</i>}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="studio-step studio-step-look">
              <h2>3. Your look</h2>
              <ul className="studio-look" id="lookList">
                <li>
                  <img src={`img/${s.id}.jpg`} alt="" />
                  <span>
                    <b>{s.name}</b>
                    {inr(s.eff)}
                  </span>
                </li>
                {t.ids.map((id) => (
                  <li key={id} data-orn={id}>
                    <img src={`img/orn/${id}-s.jpg`} alt="" />
                    <span>
                      <b>{ORN[id].name}</b>
                      {inr(ORN[id].eff)}
                    </span>
                    <button type="button" aria-label={`Remove ${ORN[id].name}`} onClick={() => clearSlot(slotOf(id))}>
                      ×
                    </button>
                  </li>
                ))}
                {!t.ids.length && <li className="hint">No accessories yet. Pick a type above, or try a suggestion.</li>}
              </ul>
            </div>

            <div className="studio-side-foot" id="sideFoot">
              <button className="btn studio-save" type="button" aria-pressed={wish.has(s.id)} onClick={saveLook}>
                <Icon>
                  <path d="M7 4h10v16l-5-3.5L7 20z" />
                </Icon>
                <span className="off">Save look</span>
                <span className="on">Look saved</span>
              </button>
              <button className="studio-share" type="button" onClick={() => openLead('send')}>
                <Icon>
                  <circle cx="6" cy="12" r="2.2" />
                  <circle cx="17" cy="6" r="2.2" />
                  <circle cx="17" cy="18" r="2.2" />
                  <path d="M8 11l7-4M8 13l7 4" />
                </Icon>
                Send look to WhatsApp
              </button>
            </div>
          </aside>

          <div className={`studio-stage${activeView === 'look' ? ' has-board' : ''}`} id="stage" ref={stageRef}>
            <div className={`studio-photo${zoom ? ' is-close' : ''}${activeView === 'look' ? ' is-back' : ''}`} id="stageArt">
              {shot === 'model' ? (
                <SareeImg key={`${s.id}|model`} id={s.id} alt={`${s.name}, ${s.tone}, worn by a model`} />
              ) : (
                <SareeImg key={`${s.id}|${shot}`} id={s.id} shot={shot} alt={`${s.name}, ${s.tone}: ${shotLabel}`} />
              )}
            </div>
            <div className="studio-board" id="stageBoard" hidden={activeView !== 'look'}>
              {activeView === 'look' && (
                <div className="sb-in">
                  <h2>Your look</h2>
                  <p className="sb-sub">
                    {n} {t.ids.length ? 'pieces' : 'piece'}, chosen by you
                  </p>
                  <div className={`sb-grid${t.ids.length > 4 ? ' many' : ''}`}>
                    <figure className="sb-saree" style={{ '--i': 0 }}>
                      <SareeImg id={s.id} />
                      <figcaption>
                        <b>{s.name}</b>
                        <span>{s.tone}</span>
                        <em>{inr(s.eff)}</em>
                      </figcaption>
                    </figure>
                    <div className="sb-orns">
                      {t.ids.map((id, i) => (
                        <figure key={id} style={{ '--i': i + 1 }}>
                          <img src={`img/orn/${id}-s.jpg`} alt="" />
                          <button type="button" aria-label={`Remove ${ORN[id].name}`} onClick={() => clearSlot(slotOf(id))}>
                            ×
                          </button>
                          <figcaption>
                            <b>{ORN[id].name}</b>
                            <em>{inr(ORN[id].eff)}</em>
                          </figcaption>
                        </figure>
                      ))}
                      {!t.ids.length && <p className="sb-empty">No accessories yet. Pick a type on the left, or try a suggestion on the right.</p>}
                    </div>
                  </div>
                  <div className="sb-foot">
                    <span>{saving ? `You save ${inr(saving)}` : 'Two or more accessories take 10% off'}</span>
                    <b>{inr(shownTotal)}</b>
                    <button className="btn" type="button" onClick={add}>
                      Add look to bag
                    </button>
                  </div>
                </div>
              )}
            </div>
            <div className="studio-tools" id="stageTools">
              <button type="button" aria-pressed={zoom} onClick={() => setZoom((z) => !z)}>
                <Icon>
                  <circle cx="11" cy="11" r="6.5" />
                  <path d="M20 20l-4.2-4.2" />
                  <path d={zoom ? 'M8.5 11h5' : 'M8.5 11h5M11 8.5v5'} />
                </Icon>
                Zoom
              </button>
              <button type="button" aria-pressed={wish.has(s.id)} onClick={() => toggleWish(s.id)}>
                <Icon className="heart">
                  <path d="M12 20s-7-4.4-7-9.5A4 4 0 0 1 12 8a4 4 0 0 1 7 2.5C19 15.6 12 20 12 20z" />
                </Icon>
                Save
              </button>
              {document.fullscreenEnabled && (
                <button type="button" onClick={toggleFullscreen}>
                  <Icon>
                    <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
                  </Icon>
                  {fullscreen ? 'Exit' : 'Fullscreen'}
                </button>
              )}
            </div>
            <div className="studio-views" id="views" role="group" aria-label="Photo view">
              {[['model', 'Full view'], ...SHOTS, ['look', null]].map(([k, label]) => (
                <button key={k} type="button" aria-pressed={activeView === k} onClick={() => setView(k)}>
                  <Icon>{VIEW_ICONS[k]}</Icon>
                  {k === 'look' ? (
                    <>
                      Your look <i>{n}</i>
                    </>
                  ) : (
                    label
                  )}
                </button>
              ))}
            </div>
          </div>

          <aside className="studio-panel" aria-label="Suggestions and accessories">
            <div className="studio-tabs" role="tablist" aria-label="How to style">
              <button role="tab" id="tabBrowse" type="button" aria-selected={tab === 'browse'} onClick={() => setTab('browse')}>
                Browse
              </button>
              <button role="tab" id="tabSakhi" type="button" aria-selected={tab === 'sakhi'} onClick={openSakhiTab}>
                <span className="st-mono" aria-hidden="true">
                  S
                </span>
                Ask Sakhi<i>your stylist</i>
              </button>
            </div>
            <div className="studio-sakhi" id="sakhiPane" ref={sakhiPaneRef} role="tabpanel" aria-labelledby="tabSakhi" hidden={tab !== 'sakhi'}>
              {sakhiLoaded && (
                <iframe
                  ref={frameRef}
                  title="Sakhi, your stylist"
                  src={sakhiUrl({ embed: 1, room: 1, from: 'styling-room', v: SAKHI_VERSION, theme })}
                  onLoad={tellSakhi}
                />
              )}
            </div>
            <div className="studio-scroll" id="browsePane" role="tabpanel" aria-labelledby="tabBrowse" hidden={tab !== 'browse'}>
              <section className="studio-block studio-sugg">
                <div className="studio-block-h">
                  <div>
                    <h2>Style suggestions</h2>
                    <p>Three ways to wear this saree</p>
                  </div>
                </div>
                <div className="studio-looks" id="sets" role="group" aria-label="Curated looks">
                  {looks.map(([k, name, desc, lookSel, photo]) => {
                    const x = lookTotals(s, lookSel);
                    const on = sameSel(lookSel, sel);
                    return (
                      <button key={k} className="studio-lookcard" type="button" aria-pressed={on} onClick={() => setLook((l) => ({ ...l, sel: { ...lookSel } }))}>
                        <span className="lc-art">
                          {photo ? <img src={photo} alt="" loading="lazy" /> : <SareeImg id={s.id} />}
                          <span className="lc-orn">
                            {x.ids.slice(0, 3).map((id) => (
                              <img key={id} src={`img/orn/${id}-s.jpg`} alt="" loading="lazy" />
                            ))}
                          </span>
                          {on && <Check />}
                        </span>
                        <b>{name}</b>
                        <i>{desc}</i>
                        <em>{inr(x.total)}</em>
                      </button>
                    );
                  })}
                </div>
              </section>
              <section className="studio-block studio-touch">
                <div className="studio-block-h">
                  <div>
                    <h2 id="touchTitle">{tabDef[0] === 'more' ? 'Anklets, bracelets and waistbands' : tabDef[1]}</h2>
                    <p id="touchSub">{t.ids.length >= 2 ? '10% off your accessories is applied' : 'Two or more accessories take 10% off'}</p>
                  </div>
                </div>
                <div className="studio-orns" id="slots" ref={slotsRef}>
                  {tabDef[2].flatMap((slot) =>
                    OPTS[slot].map((id) => {
                      const o = ORN[id];
                      const on = sel[slot] === id;
                      return (
                        <button
                          key={id}
                          className="studio-orn"
                          type="button"
                          aria-pressed={on}
                          aria-label={`${on ? 'Remove' : 'Add'} ${o.name}, ${inr(o.eff)}`}
                          onClick={(e) => toggleOrn(slot, id, e)}
                        >
                          <span className="so-img">
                            <img src={`img/orn/${id}-s.jpg`} alt="" width="240" height="160" loading="lazy" />
                            {on ? (
                              <Check />
                            ) : (
                              <span className="so-plus" aria-hidden="true">
                                +
                              </span>
                            )}
                            {tabDef[0] === 'more' && <em>{SLOT_LABEL[slot]}</em>}
                          </span>
                          <b>{o.name}</b>
                          <i>
                            {inr(o.eff)}
                            {o.eff < o.mrp && (
                              <>
                                {' '}
                                <s>{inr(o.mrp)}</s>
                              </>
                            )}
                          </i>
                        </button>
                      );
                    })
                  )}
                </div>
              </section>
            </div>
            <div className="studio-total" id="totals" aria-live="polite">
              <div className="st-row">
                <span>
                  {n} {n === 1 ? 'piece' : 'pieces'}
                  {saving > 0 && (
                    <small key={t.save > 0 ? 'look' : 'item'} className={t.save > 0 ? 'sd-shine' : undefined}>
                      You save {inr(saving)}
                    </small>
                  )}
                </span>
                <b key={totalTick} className={totalTick ? 'sd-tick' : undefined}>
                  {inr(shownTotal)}
                </b>
              </div>
              <button className="btn room-add" type="button" onClick={add}>
                Add look to bag
              </button>
            </div>
          </aside>
        </div>
      </section>

      {createPortal(
        <div className="mobile-builder-bar" id="mobileBuilderBar" hidden={!mbarVisible}>
          <div className="mbar-info">
            <span className="mbar-name">{s.name}</span>
            <span className="mbar-total">{inr(shownTotal)}</span>
          </div>
          <button className="btn small" type="button" onClick={add}>
            Add Look
          </button>
        </div>,
        document.body
      )}
    </main>
  );
}

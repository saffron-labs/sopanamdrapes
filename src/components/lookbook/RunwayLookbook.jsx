import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

/**
 * Runway lookbook, adapted for Sopanam Drapes from a fashion-house runway
 * pattern. The looks queue up in depth across the stage, smaller, softer and
 * paler the further back they stand. Scrolling walks the front look off to the
 * right while the queue steps forward; the look number rolls over and the rail
 * beside the stage glides to the pieces of the new look (saree + ornaments).
 *
 * Looks want cut-out figures: transparent WebP, head to toe, cropped tight.
 */

gsap.registerPlugin(ScrollTrigger);

/* ---------- queue maths (unchanged from the original) ---------- */

export function offsetOf(i, pos, n) {
  if (n <= 0) return 0;
  const d = (((i - pos + 1) % n) + n) % n;
  return d - 1;
}

export function wrapIndex(i, n) {
  if (n <= 0) return 0;
  return ((Math.round(i) % n) + n) % n;
}

const SLOTS = [
  { x: 1.28, feet: 0.95, h: 0.86, blur: 0, alpha: 1 },
  { x: 0.7, feet: 0.94, h: 0.84, blur: 0, alpha: 1 },
  { x: 0.45, feet: 0.84, h: 0.6, blur: 0.0022, alpha: 1 },
  { x: 0.32, feet: 0.765, h: 0.44, blur: 0.0065, alpha: 0.95 },
  { x: 0.235, feet: 0.72, h: 0.34, blur: 0.011, alpha: 0.78 },
  { x: 0.165, feet: 0.69, h: 0.28, blur: 0.016, alpha: 0.52 },
  { x: 0.105, feet: 0.67, h: 0.23, blur: 0.021, alpha: 0.26 },
  { x: 0.065, feet: 0.66, h: 0.2, blur: 0.026, alpha: 0 },
];
const NARROW_X = [1.3, 0.6, 0.3, 0.19, 0.12, 0.07, 0.04, 0.02];

export function pose(d, w, h, n = Infinity) {
  const narrow = w < 0.9 * h;
  const k = narrow ? Math.min(1, w / (0.62 * h)) : 1;
  const s = Math.max(-1, Math.min(SLOTS.length - 2, d)) + 1;
  const i = Math.min(SLOTS.length - 2, Math.floor(s));
  const t = s - i;
  const a = SLOTS[i];
  const b = SLOTS[i + 1];
  const mix = (p, q) => p + (q - p) * t;
  const xs = narrow ? mix(NARROW_X[i], NARROW_X[i + 1]) : mix(a.x, b.x);
  const base = SLOTS[1].h * h * k;
  return {
    base,
    x: xs * w,
    y: mix(a.feet, b.feet) * h,
    scale: (mix(a.h, b.h) * h * k) / base,
    blur: mix(a.blur, b.blur) * h,
    alpha: mix(a.alpha, b.alpha) * Math.max(0, Math.min(1, n - 1 - d)),
  };
}

export function railStops(counts, cardH, gap) {
  const tops = [];
  const groups = [];
  let y = 0;
  for (const c of counts) {
    groups.push(y);
    for (let j = 0; j < c; j++) {
      tops.push(y);
      y += cardH + gap;
    }
  }
  return { tops, groups, total: y };
}

export function railScroll(pos, groups, total) {
  const n = groups.length;
  if (!n) return 0;
  const lap = Math.floor(pos / n);
  const p = pos - lap * n;
  const i = Math.floor(p);
  const t = p - i;
  const from = groups[i];
  const to = i + 1 < n ? groups[i + 1] : total;
  return lap * total + from + (to - from) * t;
}

export function wrapOffset(y, total, span) {
  if (total <= 0) return y;
  return ((((y + span) % total) + total) % total) - span;
}

const spans = (count, loop) => Math.max(0, loop ? count : count - 1);

/* ---------- pieces ---------- */

function Digit({ ch, reduced }) {
  const ref = useRef(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return undefined;
    }
    if (reduced || !ref.current) return undefined;
    const tw = gsap.fromTo(ref.current, { yPercent: 105 }, { yPercent: 0, duration: 0.55, ease: 'power3.out' });
    return () => void tw.kill();
  }, [ch, reduced]);
  return (
    <span className="rwl-dg">
      <span ref={ref}>{ch}</span>
    </span>
  );
}

/**
 * @param {{
 *   looks: { src: string, alt?: string, name?: string, products?: { name: string, price: string, src?: string, crop?: { top: number, bottom: number, x?: number }, kind?: string }[] }[],
 *   eyebrow?: string, title?: string, blurb?: string,
 *   ctaLabel?: string, onShopLook?: (i: number) => void,
 *   scrollPerLook?: number, loop?: boolean, topOffset?: number
 * }} props
 */
export function RunwayLookbook({
  looks,
  eyebrow = 'The Sopanam Runway',
  title = 'The Festive Edit',
  blurb = '',
  ctaLabel = 'Style this look',
  onShopLook,
  scrollPerLook = 0.6,
  loop = false,
  topOffset = 0,
}) {
  const count = looks.length;
  const trackRef = useRef(null);
  const stageRef = useRef(null);
  const railRef = useRef(null);
  const figRefs = useRef([]);
  const cardRefs = useRef([]);
  const pos = useRef({ v: 0 });
  const st = useRef(null);
  const size = useRef({ w: 1, h: 1, railH: 1 });
  const [index, setIndex] = useState(0);
  const [narrow, setNarrow] = useState(false);
  const [reduced, setReduced] = useState(false);

  const cards = useMemo(() => {
    const out = [];
    looks.forEach((lk, look) => (lk.products ?? []).forEach((p, j) => out.push({ look, j, p, src: p.src ?? lk.src })));
    return out;
  }, [looks]);
  const counts = useMemo(() => looks.map((lk) => (lk.products ?? []).length), [looks]);

  const render = useCallback(() => {
    const { w, h, railH } = size.current;
    const p = pos.current.v;
    for (let i = 0; i < count; i++) {
      const el = figRefs.current[i];
      if (!el) continue;
      const d = offsetOf(i, p, count);
      const q = pose(d, w, h, loop ? count : Infinity);
      // Without loop, looks already walked off stay off.
      const gone = !loop && i < p - 1;
      el.style.transform = `translate3d(${q.x.toFixed(2)}px,${q.y.toFixed(2)}px,0) scale(${q.scale.toFixed(4)})`;
      el.style.filter = q.blur > 0.15 ? `blur(${(q.blur / q.scale).toFixed(2)}px)` : 'none';
      el.style.opacity = gone ? '0' : q.alpha.toFixed(3);
      el.style.visibility = gone || q.alpha < 0.01 || q.x > w * 1.6 ? 'hidden' : 'visible';
      el.style.zIndex = String(Math.round(400 - d * 40));
    }
    const cardH = Math.max(150, railH * 0.47);
    const gap = 4;
    const stops = railStops(counts, cardH, gap);
    const scroll = railScroll(p, stops.groups, stops.total);
    for (let c = 0; c < cards.length; c++) {
      const el = cardRefs.current[c];
      if (!el) continue;
      const y = wrapOffset(stops.tops[c] - scroll, stops.total, cardH + gap);
      el.style.height = `${cardH}px`;
      el.style.transform = `translate3d(0,${y.toFixed(2)}px,0)`;
    }
    const now = wrapIndex(p, count);
    setIndex((prev) => (prev === now ? prev : now));
  }, [count, counts, cards.length, loop]);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const on = () => setReduced(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  useEffect(() => {
    const el = stageRef.current;
    const track = trackRef.current;
    if (!el || !track) return undefined;
    const ro = new ResizeObserver(() => {
      setNarrow(track.clientWidth < 720);
      size.current = { w: el.clientWidth, h: el.clientHeight, railH: railRef.current?.clientHeight ?? el.clientHeight };
      const base = pose(0, el.clientWidth, el.clientHeight).base;
      for (const f of figRefs.current) {
        if (!f) continue;
        const img = f.firstElementChild;
        if (img) img.style.height = `${base}px`;
        const shadow = f.children[1];
        if (shadow) {
          shadow.style.width = `${base * 0.36}px`;
          shadow.style.height = `${base * 0.035}px`;
        }
        const hit = f.children[2];
        if (hit) {
          hit.style.height = `${base}px`;
          hit.style.width = `${base * 0.3}px`;
        }
      }
      render();
    });
    ro.observe(el);
    ro.observe(track);
    return () => ro.disconnect();
  }, [render]);

  const steps = spans(count, loop);
  useEffect(() => {
    const track = trackRef.current;
    if (!track || count < 2) return undefined;
    let target = 0;
    const trigger = ScrollTrigger.create({
      trigger: track,
      start: `top top+=${topOffset}`,
      end: 'bottom bottom',
      snap: reduced ? undefined : { snapTo: 1 / steps, duration: { min: 0.45, max: 1.1 }, delay: 0.1, ease: 'power2.inOut' },
      onUpdate: (self) => {
        target = self.progress * steps;
      },
    });
    target = trigger.progress * steps;
    pos.current.v = target;
    const tick = (_t, dt) => {
      const p = pos.current.v;
      const next = reduced ? target : p + (target - p) * (1 - Math.exp(-dt / 160));
      if (Math.abs(next - p) < 1e-4 && next === target) return;
      pos.current.v = Math.abs(target - next) < 1e-4 ? target : next;
      render();
    };
    gsap.ticker.add(tick);
    st.current = trigger;
    render();
    return () => {
      gsap.ticker.remove(tick);
      trigger.kill();
      st.current = null;
    };
  }, [count, steps, loop, reduced, render, topOffset]);

  const bringForward = (i) => {
    const s = st.current;
    if (!s || !steps) return;
    const top = s.start + (Math.min(i, steps) / steps) * (s.end - s.start);
    window.scrollTo({ top, behavior: reduced ? 'auto' : 'smooth' });
  };

  const number = String(index + 1).padStart(2, '0');
  const look = looks[index];
  const stageH = `calc(100svh - ${topOffset}px)`;

  return (
    <section
      ref={trackRef}
      className="rwl-track full-bleed-edge"
      data-narrow={narrow ? '' : undefined}
      style={{ height: `calc(${stageH} * ${1 + steps * scrollPerLook})` }}
      aria-roledescription="carousel"
      aria-label={title}
    >
      <div className="rwl-pin" style={{ height: stageH, top: topOffset }}>
        <div className="rwl-body">
          <div ref={stageRef} className="rwl-stage">
            <div className="rwl-copy">
              <p className="eyebrow rwl-eyebrow">{eyebrow}</p>
              <h2 className="rwl-title">{title}</h2>
              {blurb && <p className="rwl-blurb">{blurb}</p>}
            </div>
            {looks.map((lk, i) => (
              <div
                key={lk.src}
                ref={(el) => {
                  figRefs.current[i] = el;
                }}
                className="rwl-fig"
              >
                <img src={lk.src} alt={lk.alt ?? ''} draggable={false} decoding="async" />
                <i />
                <button
                  type="button"
                  className="rwl-hit"
                  tabIndex={i === index ? -1 : 0}
                  aria-label={`Look ${i + 1}${lk.alt ? `: ${lk.alt}` : ''}`}
                  onClick={() => bringForward(i)}
                />
              </div>
            ))}
            <div className="rwl-foot">
              <p className="rwl-look" aria-hidden="true">
                <span>Look</span>
                <span className="rwl-num">
                  {number.split('').map((ch, i) => (
                    <Digit key={`${number.length}-${i}`} ch={ch} reduced={reduced} />
                  ))}
                </span>
              </p>
              {look?.name && <p className="rwl-name">{look.name}</p>}
              <button type="button" className="btn rwl-shop" onClick={() => onShopLook?.(index)}>
                {ctaLabel} <span aria-hidden="true">→</span>
              </button>
            </div>
          </div>
          {cards.length > 0 && (
            <div ref={railRef} className="rwl-rail" aria-label={`Pieces in look ${number}`}>
              {cards.map((c, k) => {
                const crop = c.p.crop ?? { top: 0, bottom: 1 };
                const span = Math.max(0.05, crop.bottom - crop.top);
                return (
                  <div
                    key={k}
                    ref={(el) => {
                      cardRefs.current[k] = el;
                    }}
                    className="rwl-card"
                    data-tint={c.j % 2 === 0 ? '' : undefined}
                    aria-hidden={c.look !== index}
                  >
                    {c.p.kind && <span className="rwl-kind">{c.p.kind}</span>}
                    <div className={`rwl-pic${c.p.crop ? '' : ' is-whole'}`}>
                      <img
                        src={c.src}
                        alt=""
                        draggable={false}
                        decoding="async"
                        style={
                          c.p.crop
                            ? {
                                height: `${(100 / span).toFixed(3)}%`,
                                top: `${((-crop.top / span) * 100).toFixed(3)}%`,
                                transform: `translateX(${(-(crop.x ?? 0.5) * 100).toFixed(2)}%)`,
                              }
                            : undefined
                        }
                      />
                    </div>
                    <div className="rwl-meta">
                      <span className="rwl-pname">{c.p.name}</span>
                      <span className="rwl-price">{c.p.price}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
        <p className="rwl-sr" aria-live="polite">
          {count ? `Look ${number} of ${count}${look?.alt ? `: ${look.alt}` : ''}` : ''}
        </p>
      </div>
    </section>
  );
}

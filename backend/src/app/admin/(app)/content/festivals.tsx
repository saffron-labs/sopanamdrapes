'use client';
// Site content → Festivals & offers. One card per festival: its dates, the home banner, the festive look of the
// whole site, a pop-up, and a festive discount. Everything runs only on the festival's dates (India time) and goes
// back to normal by itself afterwards. Saved with the rest of the site content: draft → preview → publish.
import { useId, useState } from 'react';
import { FESTIVE_BARS, FESTIVE_THEMES, SALE_WORLDS, type Festival, type SiteContent } from '@/lib/site-content';
import { PhotoField } from './photo-field';
import { Card, HEADLINE_HINT, LinkPicker, Text } from './fields';

type Path = (string | number)[];
export type PromoOption = { code: string; label: string; usable: boolean };

const newId = () => Math.random().toString(36).slice(2, 10).padEnd(8, '0');
const addDays = (iso: string, n: number) => new Date(new Date(`${iso}T00:00:00Z`).getTime() + n * 86400_000).toISOString().slice(0, 10);

/** Festival colours: the announcement bar, offer tags and pop-up take this colour. The rest of the site stays as it is.
 *  Keep in step with src/styles/festive.css. */
export const THEMES: Record<(typeof FESTIVE_THEMES)[number], { name: string; colour: string }> = {
  none: { name: 'Sopanam maroon', colour: '#6e1b2b' },
  onam: { name: 'Onam · leaf green', colour: '#1d4a35' },
  vishu: { name: 'Vishu · konna gold', colour: '#7a5600' },
  deepavali: { name: 'Deepavali · plum', colour: '#5b1a4a' },
  christmas: { name: 'Christmas · berry red', colour: '#8e1b20' },
  perunnal: { name: 'Perunnal · emerald', colour: '#0f4d3a' },
  pongal: { name: 'Pongal · turmeric', colour: '#8a3a0a' },
  wedding: { name: 'Wedding season · sindoor', colour: '#7a1f2b' },
};
const STILL_LIFE = '/img/festive-still-life.jpg';

/** Announcement bar backgrounds (same values as the storefront's festive.css). */
const BARS: Record<(typeof FESTIVE_BARS)[number], { name: string; bg: string; on: string }> = {
  festival: { name: 'Festival colour', bg: '', on: '#fbf6ec' },
  maroon: { name: 'Maroon', bg: '#6e1b2b', on: '#fbf6ec' },
  emerald: { name: 'Emerald', bg: '#0f4d3a', on: '#fbf6ec' },
  ink: { name: 'Ink and gold', bg: '#1f1a17', on: '#e9d6a4' },
  'maroon-gold': { name: 'Maroon to gold', bg: 'linear-gradient(90deg, #4f1220 0%, #7a1f2b 55%, #9a6a2c 100%)', on: '#fbf6ec' },
  'emerald-gold': { name: 'Emerald to gold', bg: 'linear-gradient(90deg, #0a3529 0%, #0f4d3a 55%, #8a6a2a 100%)', on: '#fbf6ec' },
  'plum-maroon': { name: 'Plum to maroon', bg: 'linear-gradient(90deg, #44143c 0%, #6e1b2b 100%)', on: '#fbf6ec' },
  kasavu: { name: 'Kasavu ivory and gold', bg: 'linear-gradient(90deg, #f4ead6 0%, #e4c784 50%, #f4ead6 100%)', on: '#3a2412' },
  marigold: { name: 'Marigold', bg: 'linear-gradient(90deg, #a83c17 0%, #d47a26 50%, #a83c17 100%)', on: '#fbf6ec' },
  'zari-night': { name: 'Zari night', bg: 'linear-gradient(90deg, #1c1714 0%, #3d2b1b 50%, #1c1714 100%)', on: '#e9d6a4' },
};

const WORLD_NAMES: Record<(typeof SALE_WORLDS)[number], string> = {
  bridal: 'Bridal', festive: 'Festive', celebrations: 'Festive', occasions: 'Occasions', everyday: 'Everyday',
};

type Template = { name: string; theme: Festival['look']['theme']; garland: boolean; days: number; eyebrow: string; headline: string; announcement: string; popup: [string, string, string]; label: string };
/** Ready-made starting points. Dates change every year, so the owner always sets them. */
const TEMPLATES: Template[] = [
  { name: 'Onam', theme: 'onam', garland: true, days: 12, eyebrow: 'Onam at Sopanam', headline: 'Kasavu for *Thiruvonam*', announcement: 'Onam offer on kasavu and silk sarees', popup: ['Onam at Sopanam', 'Kasavu, ready for *Thiruvonam*', 'Handpicked kasavu and silk sarees with matching jewellery, packed and shipped from Fort Kochi.'], label: 'Onam offer' },
  { name: 'Vishu', theme: 'vishu', garland: true, days: 7, eyebrow: 'Vishu at Sopanam', headline: 'Gold for *Vishukkani*', announcement: 'Vishu offer on festive sarees', popup: ['Vishu at Sopanam', 'Gold for the *new year*', 'Silks in konna gold and kasavu, ready to wear for Vishu morning.'], label: 'Vishu offer' },
  { name: 'Deepavali', theme: 'deepavali', garland: true, days: 10, eyebrow: 'Deepavali at Sopanam', headline: 'Silks for the *festival of lights*', announcement: 'Deepavali offer across the store', popup: ['Deepavali at Sopanam', 'Silks for the *festival of lights*', 'Kanjivaram and Banarasi silks with temple jewellery, styled for Deepavali.'], label: 'Deepavali offer' },
  { name: 'Christmas', theme: 'christmas', garland: false, days: 10, eyebrow: 'Christmas at Sopanam', headline: 'Drapes for *Christmas*', announcement: 'Christmas offer on party sarees', popup: ['Christmas at Sopanam', 'Dressed for *midnight mass*', 'Party sarees and soft silks for Christmas and the New Year.'], label: 'Christmas offer' },
  { name: 'Perunnal', theme: 'perunnal', garland: false, days: 7, eyebrow: 'Perunnal at Sopanam', headline: 'Grace for *Perunnal*', announcement: 'Perunnal offer on festive sarees', popup: ['Perunnal at Sopanam', 'Grace for *Perunnal*', 'Festive silks and organza sarees in deep, rich colours.'], label: 'Perunnal offer' },
  { name: 'Pongal', theme: 'pongal', garland: true, days: 5, eyebrow: 'Pongal at Sopanam', headline: 'Silks for the *harvest*', announcement: 'Pongal offer on festive sarees', popup: ['Pongal at Sopanam', 'Silks for the *harvest*', 'Bright silks and cottons for Pongal, ready to ship.'], label: 'Pongal offer' },
  { name: 'Wedding season', theme: 'wedding', garland: true, days: 30, eyebrow: 'Wedding season', headline: 'For the *bride* and her family', announcement: 'Wedding season offer on bridal silks', popup: ['Wedding season', 'For the *bride* and her family', 'Bridal Kanjivaram and Banarasi silks with matching temple jewellery.'], label: 'Wedding offer' },
];

function fromTemplate(t: Template | null, c: SiteContent, today: string): Festival {
  return {
    id: newId(), name: t?.name ?? '', start: today, end: addDays(today, (t?.days ?? 7) - 1),
    image: c.home.hero.image, imagePhone: c.home.phoneHero.image, focus: '50% 50%',
    eyebrow: t?.eyebrow ?? 'Sopanam Drapes', headline: t?.headline ?? '', button: 'Shop the edit', link: '/festive.html', announcement: t?.announcement ?? '',
    look: { theme: t?.theme ?? 'none', decor: t?.garland ? 'garland' : 'none', bar: 'festival' },
    popup: { on: !!t, image: '', eyebrow: t?.popup[0] ?? '', headline: t?.popup[1] ?? '', text: t?.popup[2] ?? '', button: 'Shop the offer', link: '/festive.html', code: '', delay: 4, where: 'all', repeat: 'once' },
    sale: { percent: 0, appliesTo: 'all', worlds: [], label: t?.label ?? '', countdown: false },
  };
}

function festivalStatus(f: Festival, d: string): [string, string] {
  if (d < f.start) return ['Upcoming', 'up'];
  if (d > f.end) return ['Ended', 'off'];
  return ['Showing now', 'on'];
}

const inr = (rupees: number) => `₹${rupees.toLocaleString('en-IN')}`;
const nice = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

export function FestivalsTab({ c, set, today, canPreview, promos }: {
  c: SiteContent; set: (path: Path, v: unknown) => void; today: string; canPreview: boolean; promos: PromoOption[];
}) {
  const [pick, setPick] = useState('Onam');
  const add = () => {
    const t = TEMPLATES.find((x) => x.name === pick) ?? null;
    set(['festivals'], [fromTemplate(t, c, today), ...c.festivals]);
  };
  return <>
    <Card title="Festivals and offers" sub="Plan Onam, Vishu, Deepavali or wedding season ahead of time. On its dates (India time) a festival can change the home banner and announcement bar, dress the whole site in festive colours, show a pop-up, and take a festive discount off prices. When it ends, everything goes back to normal by itself.">
      <div className="row sc-fest-add">
        <div className="field"><label htmlFor="fest-pick">Start from</label>
          <select id="fest-pick" value={pick} onChange={(e) => setPick(e.target.value)}>
            {TEMPLATES.map((t) => <option key={t.name} value={t.name}>{t.name}</option>)}
            <option value="">Blank festival</option>
          </select></div>
        <button className="btn sm" type="button" onClick={add}>Add festival</button>
      </div>
      <p className="sub">The new festival starts today. Set its real dates, check each part, then Save draft and Preview before you publish.</p>
      {c.festivals.length >= 2 ? <p className="sub">If two festivals overlap, the one higher in this list shows.</p> : null}
    </Card>
    {c.festivals.map((f, i) => (
      <FestivalCard key={f.id} f={f} at={(...k) => ['festivals', i, ...k]} set={set} today={today} canPreview={canPreview} promos={promos}
        onRemove={() => { if (confirm(`Remove ${f.name || 'this festival'}?`)) set(['festivals'], c.festivals.filter((x) => x.id !== f.id)); }} />
    ))}
  </>;
}

function Toggle({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string }) {
  const id = useId();
  return (
    <label className="sc-toggle" htmlFor={id}>
      <input id={id} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}{hint ? <span className="hint"> {hint}</span> : null}</span>
    </label>
  );
}

function Section({ title, on, children }: { title: string; on?: string; children: React.ReactNode }) {
  return (
    <details className="sc-fest-sec" open>
      <summary><span>{title}</span>{on ? <span className="sc-chip on">{on}</span> : null}</summary>
      <div className="sc-fest-body">{children}</div>
    </details>
  );
}

function FestivalCard({ f, at, set, today, canPreview, promos, onRemove }: {
  f: Festival; at: (...k: Path) => Path; set: (path: Path, v: unknown) => void; today: string; canPreview: boolean; promos: PromoOption[]; onRemove: () => void;
}) {
  const [label, cls] = festivalStatus(f, today);
  const ids = useId();
  const p = f.popup;
  const s = f.sale;
  const codeKnown = !p.code || promos.some((x) => x.code === p.code);
  const codeUsable = !p.code || promos.some((x) => x.code === p.code && x.usable);
  const example = 10000;
  return (
    <div className="card sc-fest">
      <div className="sc-fest-head">
        <span className="sc-fest-dot" aria-hidden="true" style={{ background: THEMES[f.look.theme].colour }} />
        <h2>{f.name || 'New festival'}</h2><span className={`sc-chip ${cls}`}>{label}</span>
        {canPreview
          ? <a className="btn ghost sm" href={`/?preview=1&fest=${f.id}`} target="_blank" rel="noopener" title="Shows this festival on the site even before its dates">Preview this festival ↗</a>
          : <span className="btn ghost sm sc-disabled" title="Save the draft first, then preview it" aria-disabled="true">Preview this festival</span>}
        <button className="btn ghost sm" type="button" onClick={onRemove}>Remove</button>
      </div>
      <div className="row">
        <Text label="Name" value={f.name} onChange={(v) => set(at('name'), v)} max={60} hint="only you see this" />
        <div className="field"><label htmlFor={`${ids}s`}>Starts</label><input id={`${ids}s`} type="date" value={f.start} onChange={(e) => set(at('start'), e.target.value)} /></div>
        <div className="field"><label htmlFor={`${ids}e`}>Ends <span className="hint">last day it runs</span></label><input id={`${ids}e`} type="date" value={f.end} min={f.start} onChange={(e) => set(at('end'), e.target.value)} /></div>
      </div>
      {f.end < f.start ? <div className="flash err">The end date is before the start date.</div> : null}

      <Section title="1. Home banner and announcement bar">
        <PhotoField label="Banner photo (computer)" slot="FEST" value={f.image} onChange={(v) => set(at('image'), v)} focus={f.focus} onFocus={(v) => set(at('focus'), v)} frames={['wide']} minWidth={1920} />
        <PhotoField label="Banner photo (phone)" slot="FESTPH" value={f.imagePhone} onChange={(v) => set(at('imagePhone'), v)} frames={['phone']} minWidth={900} />
        <div className="row">
          <Text label="Small line above" value={f.eyebrow} onChange={(v) => set(at('eyebrow'), v)} max={60} />
          <Text label="Headline" value={f.headline} onChange={(v) => set(at('headline'), v)} max={120} hint={HEADLINE_HINT} />
        </div>
        <div className="row">
          <Text label="Button" value={f.button} onChange={(v) => set(at('button'), v)} max={40} />
          <LinkPicker label="Button opens" value={f.link} onChange={(v) => set(at('link'), v)} />
        </div>
        <Text label="Announcement bar during these dates" value={f.announcement} onChange={(v) => set(at('announcement'), v)} max={200} hint="optional" />
      </Section>

      <Section title="2. Festive look" on={f.look.theme !== 'none' || f.look.decor !== 'none' ? 'On' : undefined}>
        <p className="sub">The site keeps its maroon, gold and ivory. The festival colour goes on the announcement bar, the offer tags on product cards and the pop-up.</p>
        <div className="sc-themes" role="radiogroup" aria-label="Festival colour">
          {FESTIVE_THEMES.map((k) => (
            <button key={k} type="button" role="radio" aria-checked={f.look.theme === k} className={`sc-theme${f.look.theme === k ? ' on' : ''}`} onClick={() => set(at('look', 'theme'), k)}>
              <span className="sc-fest-dot" style={{ background: THEMES[k].colour }} />
              <span>{THEMES[k].name}</span>
            </button>
          ))}
        </div>
        <div className="sc-bars">
          <strong>Moving offer bar at the top</strong>
          <div role="radiogroup" aria-label="Offer bar colour">
            {FESTIVE_BARS.map((k) => {
              const bar = BARS[k];
              const bg = bar.bg || THEMES[f.look.theme].colour;
              return (
                <button key={k} type="button" role="radio" aria-checked={f.look.bar === k} className={`sc-barpick${f.look.bar === k ? ' on' : ''}`} onClick={() => set(at('look', 'bar'), k)}>
                  <span className="sc-bar-sw" style={{ background: bg, color: bar.on }}>{f.announcement.trim() || 'Festive offer'}</span>
                  <span>{bar.name}</span>
                </button>
              );
            })}
          </div>
        </div>
        <div className="sc-garland">
          <img src="/img/festive-garland.webp" alt="" />
          <Toggle label="Hang a marigold thoranam under the menu" hint="a real marigold and mango leaf garland over the home page photo" checked={f.look.decor === 'garland'} onChange={(v) => set(at('look', 'decor'), v ? 'garland' : 'none')} />
        </div>
      </Section>

      <Section title="3. Pop-up" on={p.on ? 'On' : undefined}>
        <Toggle label="Show a festival pop-up" checked={p.on} onChange={(v) => set(at('popup', 'on'), v)} />
        {p.on ? <>
          <div className="sc-pop-wrap">
            <div className="sc-pop-form">
              <PhotoField label="Pop-up photo" slot="FESTPOP" value={p.image} onChange={(v) => set(at('popup', 'image'), v)} frames={['square']} minWidth={900} hint="optional; without one it shows our kasavu still life" />
              <div className="row">
                <Text label="Small line above" value={p.eyebrow} onChange={(v) => set(at('popup', 'eyebrow'), v)} max={60} />
                <Text label="Headline" value={p.headline} onChange={(v) => set(at('popup', 'headline'), v)} max={120} hint={HEADLINE_HINT} />
              </div>
              <Text label="Text" value={p.text} onChange={(v) => set(at('popup', 'text'), v)} max={300} area rows={3} />
              <div className="row">
                <Text label="Button" value={p.button} onChange={(v) => set(at('popup', 'button'), v)} max={40} />
                <LinkPicker label="Button opens" value={p.link} onChange={(v) => set(at('popup', 'link'), v)} />
              </div>
              <div className="row">
                <div className="field"><label htmlFor={`${ids}c`}>Promo code to show <span className="hint">with a Copy button</span></label>
                  <select id={`${ids}c`} value={p.code} onChange={(e) => set(at('popup', 'code'), e.target.value)}>
                    <option value="">No code</option>
                    {promos.map((x) => <option key={x.code} value={x.code}>{x.label}</option>)}
                    {!codeKnown ? <option value={p.code}>{p.code} (not found)</option> : null}
                  </select></div>
                <div className="field"><label htmlFor={`${ids}w`}>Show on</label>
                  <select id={`${ids}w`} value={p.where} onChange={(e) => set(at('popup', 'where'), e.target.value)}>
                    <option value="all">Every page</option><option value="home">Home page only</option>
                  </select></div>
              </div>
              <div className="row">
                <div className="field"><label htmlFor={`${ids}t`}>Appears after <span className="hint">seconds</span></label>
                  <input id={`${ids}t`} type="number" min={0} max={60} value={p.delay} onChange={(e) => set(at('popup', 'delay'), Math.max(0, Math.min(60, Math.round(Number(e.target.value) || 0))))} /></div>
                <div className="field"><label htmlFor={`${ids}r`}>How often</label>
                  <select id={`${ids}r`} value={p.repeat} onChange={(e) => set(at('popup', 'repeat'), e.target.value)}>
                    <option value="once">Once per shopper for this festival</option><option value="daily">At most once a day</option><option value="session">Once every visit</option>
                  </select></div>
              </div>
              {!codeUsable ? <div className="flash err">{codeKnown ? `${p.code} is switched off or outside its dates on Promo codes, so shoppers cannot use it.` : `${p.code} is not on Promo codes.`} <a href="/admin/promos">Open Promo codes</a></div> : null}
              <p className="sub">Need a code for this festival? Make it on <a href="/admin/promos">Promo codes</a> (with its own dates, minimum order and limits), then pick it here.</p>
            </div>
            <PopupPreview f={f} />
          </div>
        </> : null}
      </Section>

      <Section title="4. Festive discount" on={s.percent > 0 ? `${s.percent}% off` : undefined}>
        <p className="sub">Takes a % off the MRP on the festival&apos;s dates, on the product pages, in the bag and at checkout. If a product already has a bigger discount of its own, it keeps that one: the two never add up. A promo code still applies on top, as usual.</p>
        <div className="row">
          <div className="field"><label htmlFor={`${ids}p`}>Discount <span className="hint">% off MRP, 0 for none (max 70)</span></label>
            <input id={`${ids}p`} type="number" min={0} max={70} value={s.percent} onChange={(e) => set(at('sale', 'percent'), Math.max(0, Math.min(70, Math.round(Number(e.target.value) || 0))))} /></div>
          <div className="field"><label htmlFor={`${ids}a`}>On</label>
            <select id={`${ids}a`} value={s.appliesTo} onChange={(e) => set(at('sale', 'appliesTo'), e.target.value)}>
              <option value="all">Sarees and accessories</option><option value="sarees">Sarees only</option><option value="accessories">Accessories only</option>
            </select></div>
          <Text label="Tag on product cards" value={s.label} onChange={(v) => set(at('sale', 'label'), v)} max={30} hint={`empty shows "${f.name || 'the festival name'}"`} />
        </div>
        {s.appliesTo !== 'accessories' ? (
          <fieldset className="sc-worlds"><legend>Sarees from <span className="hint">tick none for every saree</span></legend>
            {SALE_WORLDS.filter((w) => w !== 'celebrations').map((w) => (
              <Toggle key={w} label={WORLD_NAMES[w]} checked={s.worlds.includes(w)} onChange={(v) => set(at('sale', 'worlds'), v ? [...s.worlds, w] : s.worlds.filter((x) => x !== w))} />
            ))}
          </fieldset>
        ) : null}
        <Toggle label='Count down in the announcement bar ("Offer ends in 3 days")' checked={s.countdown} onChange={(v) => set(at('sale', 'countdown'), v)} />
        {s.percent > 0
          ? <p className="sc-fest-eg">Example: a {inr(example)} saree shows <b>{inr(example - Math.round((example * s.percent) / 100))}</b> with {inr(example)} struck through, tagged “{s.label || f.name || 'Festival'} · {s.percent}% off”. Prices go back to normal after {nice(f.end)}.</p>
          : <p className="sub">No festive discount for this festival.</p>}
        {s.percent >= 40 ? <div className="flash err">{s.percent}% is a big discount. Check it twice before you publish.</div> : null}
      </Section>
    </div>
  );
}

/** A small, close-enough picture of the pop-up as shoppers will see it. */
function PopupPreview({ f }: { f: Festival }) {
  const p = f.popup;
  const src = p.image ? (p.image.startsWith('img/') ? `/${p.image}` : p.image) : STILL_LIFE;
  return (
    <figure className="sc-pop-prev" aria-label="Pop-up preview">
      <div className="sc-pop-card" style={{ ['--pa' as string]: THEMES[f.look.theme].colour }}>
        <img src={src} alt="" />
        <div className="sc-pop-txt">
          {p.eyebrow ? <small>{p.eyebrow}</small> : null}
          <strong>{(p.headline || 'Your headline').replace(/\*/g, '')}</strong>
          {p.text ? <span>{p.text}</span> : null}
          {f.sale.percent > 0 ? <em className="sc-pop-sale">{f.sale.percent}% off until {nice(f.end)}</em> : null}
          {p.code ? <span className="sc-pop-code">Use code <b>{p.code}</b> <u>Copy</u></span> : null}
          <span className="sc-pop-btn">{p.button || 'Shop the offer'}</span>
        </div>
      </div>
      <figcaption>Preview</figcaption>
    </figure>
  );
}

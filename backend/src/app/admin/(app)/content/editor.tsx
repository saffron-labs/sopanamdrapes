'use client';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import type { SiteContent } from '@/lib/site-content';
import type { PromoOption } from './festivals';
import DEFAULTS from '@/lib/site-defaults.json';
import { discardSiteDraftAction, publishSiteAction, restoreSiteAction, saveSiteDraftAction } from '../../site-content-actions';
import { PhotoField } from './photo-field';
import { Card, HEADLINE_HINT, LinkPicker, Text } from './fields';
import { FestivalsTab } from './festivals';
import { TABS, type Tab } from './tabs';

const BUILT_IN = DEFAULTS as unknown as SiteContent;
/** Celebrations was merged into Festive (Dec 2026). Its saved content is kept but no longer shown or edited. */
const MERGED = new Set<string>(['celebrations']);


const PAGE_NAMES: Record<keyof SiteContent['collections'], string> = {
  bridal: 'Bridal', festive: 'Festive & celebrations', celebrations: 'Celebrations', parties: 'Occasions (all sarees)', everyday: 'Everyday', ornaments: 'Accessories',
};
const MENU_NAMES: Record<SiteContent['menu'][number]['key'], string> = { ...PAGE_NAMES, parties: 'Occasions', styling: 'Styling Room' };
const SEO_NAMES: Record<keyof SiteContent['seo']['pages'], string> = { home: 'Home page', ...PAGE_NAMES, styling: 'Styling Room' };
const POLICY_NAMES: Record<keyof SiteContent['policies'], [string, string]> = {
  returns: ['Returns & refunds', '/returns.html'], shipping: ['Shipping', '/shipping.html'], privacy: ['Privacy policy', '/privacy.html'], terms: ['Terms & conditions', '/terms.html'],
};

/** The next menu row up (-1) or down (1) that the editor shows, skipping merged pages; -1 if none. */
function nextShown(menu: SiteContent['menu'], i: number, dir: 1 | -1): number {
  for (let j = i + dir; j >= 0 && j < menu.length; j += dir) if (!MERGED.has(menu[j]!.key)) return j;
  return -1;
}
const swap = <T,>(list: T[], a: number, b: number): T[] => { const n = [...list]; [n[a], n[b]] = [n[b]!, n[a]!]; return n; };

/** What was sent last. A refused save loads the page again, and the editor starts from this instead of the stored copy. */
let sent: SiteContent | null = null;

type Path = (string | number)[];
/** Immutable set at a path: returns a new object with only the branch along the path copied. */
function setIn<T>(obj: T, path: Path, value: unknown): T {
  if (!path.length) return value as T;
  const [k, ...rest] = path;
  const copy = (Array.isArray(obj) ? [...obj] : { ...(obj as object) }) as Record<string | number, unknown>;
  copy[k as string] = setIn(copy[k as string], rest, value);
  return copy as T;
}

const today = () => new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);


export function SiteEditor({ initial, live, hasDraft, history, sarees, promos, startTab }: {
  initial: SiteContent; live: SiteContent; hasDraft: boolean; history: { at: string; by: string }[];
  sarees: { id: string; name: string }[]; promos: PromoOption[]; startTab: Tab;
}) {
  const refused = useSearchParams().has('err');
  const [c, setC] = useState<SiteContent>(() => (refused && sent) || initial);
  useEffect(() => { if (!refused) sent = null; }, [refused]);
  const [tab, setTab] = useState<Tab>(startTab);
  const [page, setPage] = useState<keyof SiteContent['collections']>('bridal');
  const [policy, setPolicy] = useState<keyof SiteContent['policies']>('returns');
  const saved = useMemo(() => JSON.stringify(initial), [initial]);
  const json = JSON.stringify(c);
  const dirty = json !== saved;
  const isLive = json === JSON.stringify(live);
  const set = (path: Path, v: unknown) => setC((prev) => setIn(prev, path, v));

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (dirty) e.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const go = (t: Tab) => { setTab(t); const u = new URL(location.href); u.searchParams.set('tab', t); u.searchParams.delete('ok'); u.searchParams.delete('err'); history_replace(u); };

  const status = dirty ? ['Unsaved changes', 'is-warn'] : hasDraft && !isLive ? ['Draft saved, not published yet', 'is-draft'] : ['Everything here is live on the site', 'is-live'];
  const d = today();
  const hero = c.home.hero;
  const col = c.collections[page];

  return (
    <div className="sc">
      <div className="sc-bar">
        <span className={`sc-status ${status[1]}`}>{status[0]}</span>
        <div className="actions">
          <form action={saveSiteDraftAction} onSubmit={() => { sent = c; }}><input type="hidden" name="tab" value={tab} /><input type="hidden" name="content" value={json} />
            <button className="btn ghost sm" type="submit" disabled={!dirty}>Save draft</button></form>
          {hasDraft && !dirty
            ? <a className="btn ghost sm" href="/?preview=1" target="_blank" rel="noopener">Preview on the site ↗</a>
            : <span className="btn ghost sm sc-disabled" title="Save the draft first, then preview it" aria-disabled="true">Preview on the site</span>}
          <form action={publishSiteAction} onSubmit={(e) => { if (confirm('Publish these changes to the live site now?')) sent = c; else e.preventDefault(); }}>
            <input type="hidden" name="tab" value={tab} /><input type="hidden" name="content" value={json} />
            <button className="btn sm" type="submit" disabled={isLive}>Publish</button></form>
          {hasDraft ? <form action={discardSiteDraftAction} onSubmit={(e) => { if (!confirm('Throw away the draft and go back to what is live?')) e.preventDefault(); }}>
            <input type="hidden" name="tab" value={tab} /><button className="btn ghost sm" type="submit">Discard draft</button></form> : null}
        </div>
      </div>

      <nav className="sc-tabs" aria-label="Sections">
        {TABS.map(([k, l]) => <button key={k} type="button" className={tab === k ? 'on' : ''} aria-current={tab === k ? 'page' : undefined} onClick={() => go(k)}>{l}</button>)}
      </nav>

      {tab === 'home' && <>
        <Card title="Announcement bar" sub="A thin strip at the very top of every page. Leave it empty to hide it. A festival banner can replace it on its dates.">
          <Text label="Announcement" value={c.announcement} onChange={(v) => set(['announcement'], v)} max={200} hint="e.g. Free shipping across India this Onam" />
        </Card>
        <Card title="Main banner (computer)" sub="The big photo at the top of the home page on computers and tablets.">
          <PhotoField label="Banner photo" slot="HOME" value={hero.image} fallback={BUILT_IN.home.hero.image} onChange={(v) => set(['home', 'hero', 'image'], v)}
            focus={hero.focus} onFocus={(v) => set(['home', 'hero', 'focus'], v)} frames={['wide']} minWidth={1920} hint="Landscape, at least 1920px wide. Leave space on the left for the words." />
          <PhotoField label="Same banner, cropped for tablets" slot="HOMETAB" value={hero.imagePhone} fallback={BUILT_IN.home.hero.imagePhone} onChange={(v) => set(['home', 'hero', 'imagePhone'], v)} frames={['phone']} minWidth={1000} hint="Used on small tablets. Upright photos work best." />
          <div className="row">
            <Text label="Small line above" value={hero.eyebrow} onChange={(v) => set(['home', 'hero', 'eyebrow'], v)} max={60} />
            <Text label="Headline" value={hero.headline} onChange={(v) => set(['home', 'hero', 'headline'], v)} max={120} hint={HEADLINE_HINT} />
          </div>
          <div className="row">
            <Text label="Main button" value={hero.button} onChange={(v) => set(['home', 'hero', 'button'], v)} max={40} hint="opens the Styling Room" />
            <Text label="Second button" value={hero.button2} onChange={(v) => set(['home', 'hero', 'button2'], v)} max={40} hint="scrolls to the occasions" />
          </div>
          <Text label="Photo description for screen readers and Google" value={hero.alt} onChange={(v) => set(['home', 'hero', 'alt'], v)} max={300} />
        </Card>
        <Card title="Phone home banner" sub="The rounded banner near the top of the home page on phones.">
          <PhotoField label="Phone banner photo" slot="HOMEPH" value={c.home.phoneHero.image} fallback={BUILT_IN.home.phoneHero.image} onChange={(v) => set(['home', 'phoneHero', 'image'], v)} frames={['phone']} minWidth={900} />
          <div className="row">
            <Text label="Tag" value={c.home.phoneHero.tag} onChange={(v) => set(['home', 'phoneHero', 'tag'], v)} max={40} />
            <Text label="Headline" value={c.home.phoneHero.headline} onChange={(v) => set(['home', 'phoneHero', 'headline'], v)} max={80} hint="a new line breaks the line" area rows={2} />
          </div>
          <div className="row">
            <Text label="Line under it" value={c.home.phoneHero.text} onChange={(v) => set(['home', 'phoneHero', 'text'], v)} max={160} />
            <Text label="Button" value={c.home.phoneHero.button} onChange={(v) => set(['home', 'phoneHero', 'button'], v)} max={40} />
            <LinkPicker label="Button opens" value={c.home.phoneHero.link} onChange={(v) => set(['home', 'phoneHero', 'link'], v)} />
          </div>
        </Card>
        <Card title="Saree collection heading">
          <div className="row">
            <Text label="Small line above" value={c.home.collection.eyebrow} onChange={(v) => set(['home', 'collection', 'eyebrow'], v)} max={60} />
            <Text label="Heading" value={c.home.collection.title} onChange={(v) => set(['home', 'collection', 'title'], v)} max={80} />
          </div>
          <Text label="Line under it" value={c.home.collection.sub} onChange={(v) => set(['home', 'collection', 'sub'], v)} max={200} />
        </Card>
        <Card title="Accessories banner">
          <PhotoField label="Accessories photo" slot="HOMEACC" value={c.home.accessories.image} fallback={BUILT_IN.home.accessories.image} onChange={(v) => set(['home', 'accessories', 'image'], v)} frames={['wide']} minWidth={1400} />
          <div className="row">
            <Text label="Small line above" value={c.home.accessories.eyebrow} onChange={(v) => set(['home', 'accessories', 'eyebrow'], v)} max={60} />
            <Text label="Heading" value={c.home.accessories.title} onChange={(v) => set(['home', 'accessories', 'title'], v)} max={80} />
          </div>
          <Text label="Line under it" value={c.home.accessories.sub} onChange={(v) => set(['home', 'accessories', 'sub'], v)} max={200} />
        </Card>
        <Card title="Our heritage" sub="The story section near the bottom of the home page.">
          <PhotoField label="Heritage photo" slot="HERITAGE" value={c.home.heritage.image} fallback={BUILT_IN.home.heritage.image} onChange={(v) => set(['home', 'heritage', 'image'], v)} frames={['square']} minWidth={1200} />
          <div className="row">
            <Text label="Small line above" value={c.home.heritage.eyebrow} onChange={(v) => set(['home', 'heritage', 'eyebrow'], v)} max={60} />
            <Text label="Heading" value={c.home.heritage.title} onChange={(v) => set(['home', 'heritage', 'title'], v)} max={120} hint="a new line breaks the line" area rows={2} />
          </div>
          <Text label="Story" value={c.home.heritage.text} onChange={(v) => set(['home', 'heritage', 'text'], v)} max={800} area />
          <Text label="Photo description" value={c.home.heritage.alt} onChange={(v) => set(['home', 'heritage', 'alt'], v)} max={300} />
          <p className="sub">Shown under &ldquo;Know more&rdquo;:</p>
          {c.home.heritage.pillars.map((p, i) => (
            <div className="row" key={i}>
              <Text label={`Point ${i + 1}`} value={p.title} onChange={(v) => set(['home', 'heritage', 'pillars', i, 'title'], v)} max={80} />
              <Text label="Detail" value={p.text} onChange={(v) => set(['home', 'heritage', 'pillars', i, 'text'], v)} max={300} />
            </div>
          ))}
        </Card>
      </>}

      {tab === 'collections' && <>
        <div className="sc-sub" role="tablist" aria-label="Page">
          {(Object.keys(PAGE_NAMES) as (keyof SiteContent['collections'])[]).filter((k) => !MERGED.has(k)).map((k) => <button key={k} type="button" role="tab" aria-selected={page === k} className={page === k ? 'on' : ''} onClick={() => setPage(k)}>{PAGE_NAMES[k]}</button>)}
        </div>
        <Card title={`${PAGE_NAMES[page]} banner`} sub="The photo and words at the top of this page.">
          <PhotoField key={`${page}-d`} label="Banner photo" slot={`PG${page.toUpperCase().slice(0, 10)}`} value={col.image} fallback={BUILT_IN.collections[page].image} onChange={(v) => set(['collections', page, 'image'], v)}
            focus={col.focus} onFocus={(v) => set(['collections', page, 'focus'], v)} frames={page === 'bridal' ? ['wide'] : ['banner']} minWidth={1920} />
          <PhotoField key={`${page}-p`} label="Phone and tablet crop" slot={`PH${page.toUpperCase().slice(0, 10)}`} value={col.imagePhone} fallback={BUILT_IN.collections[page].imagePhone} onChange={(v) => set(['collections', page, 'imagePhone'], v)} frames={['phone']} minWidth={900} />
          <div className="row">
            <Text label="Small line above" value={col.eyebrow} onChange={(v) => set(['collections', page, 'eyebrow'], v)} max={60} />
            <Text label="Headline" value={col.headline} onChange={(v) => set(['collections', page, 'headline'], v)} max={120} hint={HEADLINE_HINT} area rows={2} />
          </div>
          <Text label="Line under the headline" value={col.lead} onChange={(v) => set(['collections', page, 'lead'], v)} max={300} hint="optional" />
          <Text label="Photo description" value={col.alt} onChange={(v) => set(['collections', page, 'alt'], v)} max={300} />
        </Card>
        <Card title="Page heading and styled look">
          <div className="row">
            <Text label="Heading above the sarees" value={col.title} onChange={(v) => set(['collections', page, 'title'], v)} max={80} />
            {page !== 'ornaments' ? (
              <div className="field"><label htmlFor="leadSaree">Saree in &ldquo;Complete the look&rdquo; <span className="hint">styled with its default accessories</span></label>
                <select id="leadSaree" value={col.leadSaree} onChange={(e) => set(['collections', page, 'leadSaree'], e.target.value)}>
                  {sarees.map((s) => <option key={s.id} value={s.id}>{s.id} · {s.name}</option>)}
                  {!sarees.some((s) => s.id === col.leadSaree) ? <option value={col.leadSaree}>{col.leadSaree}</option> : null}
                </select></div>
            ) : null}
          </div>
          {page !== 'ornaments' ? <Text label="Line under the heading" value={col.sub} onChange={(v) => set(['collections', page, 'sub'], v)} max={300} /> : null}
          <p className="sub">Which sarees appear on this page is set on each saree (its occasions) in Products.</p>
        </Card>
      </>}

      {tab === 'menu' && <Card title="Menu" sub="Rename, reorder or hide pages in the top menu. A hidden page still opens from links, it just leaves the menu.">
        <table className="sc-menu"><thead><tr><th>Order</th><th>Page</th><th>Menu label</th><th>Show</th></tr></thead><tbody>
          {c.menu.map((m, i) => MERGED.has(m.key) ? null : (
            <tr key={m.key}>
              <td className="actions">
                <button className="btn ghost sm" type="button" aria-label={`Move ${m.label} up`} disabled={nextShown(c.menu, i, -1) < 0} onClick={() => set(['menu'], swap(c.menu, i, nextShown(c.menu, i, -1)))}>↑</button>
                <button className="btn ghost sm" type="button" aria-label={`Move ${m.label} down`} disabled={nextShown(c.menu, i, 1) < 0} onClick={() => set(['menu'], swap(c.menu, i, nextShown(c.menu, i, 1)))}>↓</button>
              </td>
              <td>{MENU_NAMES[m.key]}</td>
              <td><input aria-label={`Menu label for ${MENU_NAMES[m.key]}`} value={m.label} maxLength={30} onChange={(e) => set(['menu', i, 'label'], e.target.value)} /></td>
              <td><input type="checkbox" aria-label={`Show ${m.label} in the menu`} checked={!m.hidden} onChange={(e) => set(['menu', i, 'hidden'], !e.target.checked)} /></td>
            </tr>
          ))}
        </tbody></table>
      </Card>}

      {tab === 'contact' && <Card title="Contact and store details" sub="Used in the footer, on product pages, in checkout and in order help links. One change updates them everywhere.">
        <div className="row">
          <Text label="WhatsApp number" value={c.contact.whatsapp} onChange={(v) => set(['contact', 'whatsapp'], v.replace(/\D/g, ''))} max={15} hint="digits only, with 91 in front" />
          <Text label="Phone number as shown" value={c.contact.phone} onChange={(v) => set(['contact', 'phone'], v)} max={30} hint="+91 99623 56655" />
          <Text label="Email" value={c.contact.email} onChange={(v) => set(['contact', 'email'], v.trim())} max={200} />
        </div>
        <div className="row">
          <Text label="Store address" value={c.contact.address} onChange={(v) => set(['contact', 'address'], v)} max={200} />
          <Text label="Opening hours" value={c.contact.hours} onChange={(v) => set(['contact', 'hours'], v)} max={120} />
        </div>
        <div className="row">
          <Text label="Instagram link" value={c.contact.instagram} onChange={(v) => set(['contact', 'instagram'], v.trim())} max={300} hint="https://instagram.com/…" />
          <Text label="Facebook link" value={c.contact.facebook} onChange={(v) => set(['contact', 'facebook'], v.trim())} max={300} />
          <Text label="YouTube link" value={c.contact.youtube} onChange={(v) => set(['contact', 'youtube'], v.trim())} max={300} />
        </div>
        {c.contact.whatsapp ? <p className="sub">Test the WhatsApp link: <a href={`https://wa.me/${c.contact.whatsapp}`} target="_blank" rel="noopener noreferrer">wa.me/{c.contact.whatsapp} ↗</a></p> : null}
        {c.contact.whatsapp === '919847012345' ? <div className="flash err">This is still the placeholder number from the demo site. Put the store&rsquo;s real WhatsApp number here before going live.</div> : null}
      </Card>}

      {tab === 'promises' && <Card title="The four promises" sub="Shown under the home banner and on every saree page. The icons stay the same, in this order: silk, delivery, returns, stylist.">
        {c.promises.map((p, i) => (
          <div className="row" key={i}>
            <Text label={`Promise ${i + 1}`} value={p.title} onChange={(v) => set(['promises', i, 'title'], v)} max={60} />
            <Text label="Small line" value={p.text} onChange={(v) => set(['promises', i, 'text'], v)} max={120} />
          </div>
        ))}
      </Card>}

      {tab === 'policies' && <>
        <div className="sc-sub" role="tablist" aria-label="Policy">
          {(Object.keys(POLICY_NAMES) as (keyof SiteContent['policies'])[]).map((k) => <button key={k} type="button" role="tab" aria-selected={policy === k} className={policy === k ? 'on' : ''} onClick={() => setPolicy(k)}>{POLICY_NAMES[k][0]}</button>)}
        </div>
        <Card title={POLICY_NAMES[policy][0]} sub={`Shown at ${POLICY_NAMES[policy][1]} and linked from the footer. Razorpay checks these pages before it turns on payments. These are starting drafts: please have the store check them.`}>
          <Text label="Page title" value={c.policies[policy].title} onChange={(v) => set(['policies', policy, 'title'], v)} max={80} />
          <Text label="Page text" value={c.policies[policy].body} onChange={(v) => set(['policies', policy, 'body'], v)} max={20000} area rows={18}
            hint="## at the start of a line makes a heading, - makes a bullet, 1. makes a numbered step, a blank line starts a new paragraph" />
          <p className="sub">The store&rsquo;s contact details from &ldquo;Contact &amp; store&rdquo; are added at the bottom of every policy page.</p>
        </Card>
      </>}

      {tab === 'seo' && <>
        <Card title="Share preview" sub="The picture WhatsApp, Facebook and Instagram show when someone shares a link to the site.">
          <PhotoField label="Share image" slot="SHARE" value={c.seo.shareImage} fallback={BUILT_IN.seo.shareImage} onChange={(v) => set(['seo', 'shareImage'], v)} frames={['share']} minWidth={1200} hint="1200 × 630 works best." />
        </Card>
        <Card title="Google titles and descriptions" sub="What Google shows for each page. Titles around 60 letters and descriptions around 155 show in full.">
          {(Object.keys(SEO_NAMES) as (keyof SiteContent['seo']['pages'])[]).filter((k) => !MERGED.has(k)).map((k) => (
            <div key={k} className="sc-seo">
              <strong>{SEO_NAMES[k]}</strong>
              <div className="row">
                <Text label="Title" value={c.seo.pages[k].title} onChange={(v) => set(['seo', 'pages', k, 'title'], v)} max={80} />
                <Text label="Description" value={c.seo.pages[k].description} onChange={(v) => set(['seo', 'pages', k, 'description'], v)} max={200} area rows={2} />
              </div>
              <div className="sc-serp"><span className="t">{c.seo.pages[k].title || 'Sopanam Drapes'}</span><span className="d">{c.seo.pages[k].description}</span></div>
            </div>
          ))}
        </Card>
      </>}

      {tab === 'festivals' && <FestivalsTab c={c} set={set} today={d} canPreview={!dirty} promos={promos} />}

      {tab === 'history' && <Card title="Versions and undo" sub="Each time you publish, the version it replaces is kept here (the last 10). Restoring one puts it straight back on the site, and keeps the current one here too, so a restore can be undone.">
        {history.length === 0 ? <p className="sub">Nothing has been published from this page yet. The site shows the original content.</p> : (
          <table><thead><tr><th>Replaced on</th><th>Replaced by</th><th></th></tr></thead><tbody>
            {history.map((h, i) => (
              <tr key={h.at + i}>
                <td>{new Date(h.at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' })}</td>
                <td>{h.by}</td>
                <td><form action={restoreSiteAction} onSubmit={(e) => { if (!confirm('Put this version back on the live site?')) e.preventDefault(); }}>
                  <input type="hidden" name="tab" value="history" /><input type="hidden" name="index" value={i} />
                  <button className="btn ghost sm" type="submit">{i === 0 ? 'Undo last publish' : 'Restore this version'}</button></form></td>
              </tr>
            ))}
          </tbody></table>
        )}
        <p className="sub">Every publish and restore is also in the Activity log, with what changed.</p>
      </Card>}
    </div>
  );
}

function history_replace(u: URL) { window.history.replaceState(null, '', u); }

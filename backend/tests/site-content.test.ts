import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db/client';
import { auditLog, settings } from '@/db/schema';
import type { AdminCtx } from '@/lib/audit';
import { DEFAULT_SITE, activeFestival, festivalSchema, getLiveSite, getSiteState, normalise, siteContentSchema, type SiteContent } from '@/lib/site-content';
import { withPageMeta } from '@/lib/storefront-meta';
import { adminDiscardSiteDraft, adminPublishSite, adminRestoreSite, adminSaveSiteDraft } from '@/services/site-content';
import { freshDb } from './helpers';

let d: Db;
const owner: AdminCtx = { id: '00000000-0000-0000-0000-000000000001', email: 'owner@shop.test', role: 'owner', ip: '1.1.1.1', ua: 'vitest' };
const staff: AdminCtx = { ...owner, email: 'staff@shop.test', role: 'staff' };
const withHeadline = (h: string): SiteContent => ({ ...DEFAULT_SITE, home: { ...DEFAULT_SITE.home, hero: { ...DEFAULT_SITE.home.hero, headline: h } } });

beforeEach(async () => { d = await freshDb(); });

describe('site content', () => {
  it('ships valid built-in content', () => {
    expect(siteContentSchema.safeParse(DEFAULT_SITE).success).toBe(true);
  });

  it('shows the built-in content, and the old Settings announcement, before anything is published', async () => {
    await d.insert(settings).values({ key: 'announcement', value: 'Onam sale' });
    const live = await getLiveSite(d, { fresh: true });
    expect(live.home.hero.headline).toBe('Drape your dream.');
    expect(live.announcement).toBe('Onam sale');
  });

  it('keeps a draft out of the live site until it is published', async () => {
    await adminSaveSiteDraft(d, owner, withHeadline('Silk for Onam'));
    expect((await getLiveSite(d, { fresh: true })).home.hero.headline).toBe('Drape your dream.');
    const s = await getSiteState(d);
    expect(s.hasDraft).toBe(true);
    expect(s.draft.home.hero.headline).toBe('Silk for Onam');
    await adminDiscardSiteDraft(d, owner);
    expect((await getSiteState(d)).hasDraft).toBe(false);
  });

  it('publishes, keeps the replaced version, logs it, and can undo', async () => {
    await adminPublishSite(d, owner, withHeadline('One'));
    await adminPublishSite(d, owner, withHeadline('Two'));
    expect((await getLiveSite(d, { fresh: true })).home.hero.headline).toBe('Two');
    expect((await getSiteState(d)).history).toHaveLength(2);
    await adminRestoreSite(d, owner, 0);
    expect((await getLiveSite(d, { fresh: true })).home.hero.headline).toBe('One');
    const s = await getSiteState(d);
    expect(s.history).toHaveLength(3);
    expect((await d.select().from(auditLog)).map((r) => r.action)).toEqual(['site.publish', 'site.publish', 'site.restore']);
  });

  it('keeps only the last 10 versions', async () => {
    for (let i = 0; i < 12; i++) await adminPublishSite(d, owner, withHeadline(`v${i}`));
    expect((await getSiteState(d)).history).toHaveLength(10);
  });

  it('refuses staff, scripts in photo addresses, and off-site links', async () => {
    await expect(adminSaveSiteDraft(d, staff, DEFAULT_SITE)).rejects.toThrow();
    const bad = { ...DEFAULT_SITE, home: { ...DEFAULT_SITE.home, hero: { ...DEFAULT_SITE.home.hero, image: 'javascript:alert(1)' } } };
    await expect(adminSaveSiteDraft(d, owner, bad)).rejects.toThrow(/photo/);
    const off = { ...DEFAULT_SITE, home: { ...DEFAULT_SITE.home, phoneHero: { ...DEFAULT_SITE.home.phoneHero, link: 'https://evil.test' } } };
    await expect(adminSaveSiteDraft(d, owner, off)).rejects.toThrow();
  });

  it('fills fields missing from an older saved copy with the built-in ones', () => {
    const old = JSON.parse(JSON.stringify(DEFAULT_SITE));
    delete old.festivals; delete old.contact.youtube; old.home.hero.headline = 'Kept';
    const n = normalise(old);
    expect(n.home.hero.headline).toBe('Kept');
    expect(n.festivals).toEqual([]);
    expect(n.contact.youtube).toBe('');
  });

  it('shows a festival banner only on its dates', () => {
    // Saved before the festive look, pop-up and sale existed: still parses, with everything switched off.
    const f = festivalSchema.parse({ id: 'onam2027', name: 'Onam', start: '2027-08-20', end: '2027-09-05', image: 'img/x.jpg', imagePhone: '', focus: '50% 50%', eyebrow: '', headline: 'Onam', button: 'Shop', link: '/festive.html', announcement: '' });
    expect(f.look.theme).toBe('none');
    expect(f.popup.on).toBe(false);
    expect(f.sale.percent).toBe(0);
    const c = { ...DEFAULT_SITE, festivals: [f] };
    expect(activeFestival(c, '2027-08-19')).toBeUndefined();
    expect(activeFestival(c, '2027-08-20')?.id).toBe('onam2027');
    expect(activeFestival(c, '2027-09-05')?.id).toBe('onam2027');
    expect(activeFestival(c, '2027-09-06')).toBeUndefined();
  });

  it('puts page titles and share data in the HTML, escaped', () => {
    const shell = '<html><head><title>Sopanam Drapes</title><meta name="description" content="x" /><meta property="og:title" content="x" /><meta property="og:description" content="x" /><meta property="og:image" content="x" /></head><body></body></html>';
    const c = { ...DEFAULT_SITE, seo: { ...DEFAULT_SITE.seo, pages: { ...DEFAULT_SITE.seo.pages, bridal: { title: 'Brides "&" <silk>', description: '</script><script>alert(1)</script>' } } } };
    const html = withPageMeta(shell, c, 'bridal.html', 'https://shop.test');
    expect(html).toContain('<title>Brides &quot;&amp;&quot; &lt;silk&gt;</title>');
    expect(html).toContain('content="&lt;/script&gt;&lt;script&gt;alert(1)&lt;/script&gt;"');
    expect(html).not.toMatch(/<\/script><script>alert/);
    expect(html).toContain('window.__SITE__=');
    const policy = withPageMeta(shell, DEFAULT_SITE, 'returns.html', 'https://shop.test');
    expect(policy).toContain('<title>Returns &amp; Refunds · Sopanam Drapes</title>');
  });
});

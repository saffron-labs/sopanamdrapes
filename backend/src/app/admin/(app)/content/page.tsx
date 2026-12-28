import { createHash } from 'node:crypto';
import { asc } from 'drizzle-orm';
import { db } from '@/db/client';
import { sarees } from '@/db/schema';
import { requireAdmin } from '@/admin/session';
import { adminSiteState } from '@/services/site-content';
import { listPromos } from '@/services/admin-misc';
import type { PromoOption } from './festivals';
import { Flash, Head, one, type SP } from '../../ui';
import { SiteEditor } from './editor';
import { TABS, type Tab } from './tabs';
import './site-content.css';

export const dynamic = 'force-dynamic';

export default async function SiteContentPage({ searchParams }: { searchParams: SP }) {
  const ctx = await requireAdmin('content.write');
  const sp = await searchParams;
  const d = db();
  const state = await adminSiteState(d, ctx);
  const list = await d.select({ id: sarees.id, name: sarees.name }).from(sarees).orderBy(asc(sarees.id));
  // Codes a festival pop-up can show. One that has ended, is switched off or is used up is flagged in the editor.
  const now = new Date();
  const promos: PromoOption[] = (await listPromos(d, ctx).catch(() => [])).map((p) => {
    const usable = p.active && (!p.endsAt || p.endsAt > now) && (p.usageLimit == null || p.usedCount < p.usageLimit);
    const offer = p.kind === 'percent' ? `${p.value}% off` : `₹${(p.value / 100).toLocaleString('en-IN')} off`;
    return { code: p.code, usable, label: `${p.code} · ${offer}${usable ? '' : ' (not usable now)'}` };
  });
  const t = one(sp.tab);
  const tab: Tab = (TABS.some(([k]) => k === t) ? t : 'home') as Tab;
  return (
    <>
      <Head title="Site content" sub="Photos, words and contact details on the website. Save a draft, preview it on the site, then publish. The design, colours and layout stay as they are." />
      <Flash ok={one(sp.ok)} err={one(sp.err)} />
      <SiteEditor key={createHash('sha1').update(JSON.stringify([state.draft, state.live, state.hasDraft, state.history])).digest('hex')}
        initial={state.draft} live={state.live} hasDraft={state.hasDraft} history={state.history} sarees={list} promos={promos} startTab={tab} />
    </>
  );
}

import { createHash } from 'node:crypto';
import { asc } from 'drizzle-orm';
import { db } from '@/db/client';
import { sarees } from '@/db/schema';
import { requireAdmin } from '@/admin/session';
import { adminSiteState } from '@/services/site-content';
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
  const t = one(sp.tab);
  const tab: Tab = (TABS.some(([k]) => k === t) ? t : 'home') as Tab;
  return (
    <>
      <Head title="Site content" sub="Photos, words and contact details on the website. Save a draft, preview it on the site, then publish. The design, colours and layout stay as they are." />
      <Flash ok={one(sp.ok)} err={one(sp.err)} />
      <SiteEditor key={createHash('sha1').update(JSON.stringify([state.draft, state.live, state.hasDraft, state.history])).digest('hex')}
        initial={state.draft} live={state.live} hasDraft={state.hasDraft} history={state.history} sarees={list} startTab={tab} />
    </>
  );
}

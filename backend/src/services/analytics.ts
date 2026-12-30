import { sql } from 'drizzle-orm';
import type { Db } from '@/db/client';
import { analyticsEvents, leads, visitorSessions } from '@/db/schema';
import { rowsOf } from '@/lib/sql-rows';

// ───────────── Collecting ─────────────
export const TRACK_TYPES = ['pageview', 'heartbeat', 'view_product', 'add_to_cart', 'begin_checkout', 'purchase'] as const;
type TrackType = (typeof TRACK_TYPES)[number];

type TrackInput = {
  sid: string; vid: string; type: TrackType; path: string;
  ref?: string; utm?: string; pid?: string; label?: string; valuePaise?: number; isNew?: boolean; device?: 'mobile' | 'tablet' | 'desktop';
};

const BOT = /bot|crawl|spider|slurp|preview|headless|lighthouse|pingdom|uptime|curl|wget|python-requests|facebookexternalhit|whatsapp/i;

/** Names a visit by where it came from. Only the host of the referrer is kept. */
function sourceOf(ref: string | undefined, utm: string | undefined): string {
  const u = (utm ?? '').toLowerCase();
  const h = (ref ?? '').toLowerCase();
  const probe = `${u} ${h}`;
  if (/instagram|ig\b|l\.instagram/.test(probe)) return 'Instagram';
  if (/facebook|fb\b|fb\.com|l\.facebook/.test(probe)) return 'Facebook';
  if (/whatsapp|wa\.me/.test(probe)) return 'WhatsApp';
  if (/youtube|youtu\.be/.test(probe)) return 'YouTube';
  if (/google/.test(probe)) return 'Google';
  if (/bing|duckduckgo|yahoo|ecosia/.test(probe)) return 'Search';
  if (h) return 'Other site';
  if (u) return 'Campaign';
  return 'Direct';
}

export async function recordTrack(db: Db, i: TrackInput, ua: string): Promise<void> {
  if (BOT.test(ua)) return;
  const bump = i.type === 'pageview' ? 1 : 0;
  await db.insert(visitorSessions).values({
    id: i.sid, visitorId: i.vid, landingPath: i.path, lastPath: i.path,
    referrer: (i.ref ?? '').slice(0, 80), source: sourceOf(i.ref, i.utm),
    device: i.device ?? 'desktop', isNew: !!i.isNew, pageviews: bump,
  }).onConflictDoUpdate({
    target: visitorSessions.id,
    set: {
      lastSeen: sql`now()`,
      lastPath: i.type === 'heartbeat' ? sql`${visitorSessions.lastPath}` : i.path,
      pageviews: sql`${visitorSessions.pageviews} + ${bump}`,
    },
  });
  if (i.type === 'heartbeat') return;
  await db.insert(analyticsEvents).values({
    sessionId: i.sid, visitorId: i.vid, type: i.type, path: i.path,
    pid: i.pid ?? null, label: i.label ?? null, valuePaise: i.valuePaise ?? null,
  });
}

type LeadInput = { name: string; phone: string; via: string; vid?: string; };

export async function recordLead(db: Db, i: LeadInput): Promise<void> {
  await db.insert(leads).values({ name: i.name.slice(0, 80), phone: i.phone, via: i.via.slice(0, 24), visitorId: i.vid ?? null }).onConflictDoUpdate({
    target: leads.phone,
    set: { name: sql`case when excluded.name <> '' then excluded.name else ${leads.name} end`, updatedAt: sql`now()` },
  });
  // Bought or not comes from the orders saved for this number, never from what a browser says.
  await db.execute(sql`update leads l set converted_at = coalesce(l.converted_at, o.created_at), order_value_paise = o.total_paise
    from (select created_at, total_paise from orders where right(contact_phone, 10) = ${i.phone} and status not in ('pending_payment', 'cancelled') order by created_at desc limit 1) o
    where l.phone = ${i.phone}`);
}

// ───────────── Reading ─────────────
const TODAY = sql`(date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata')`;
const IST = sql`'Asia/Kolkata'`;

const FEED: Record<string, (p: string, l: string | null) => string> = {
  pageview: (p) => (p === '/' ? 'Opened the home page' : `Looking at ${p}`),
  view_product: (_p, l) => `Viewed ${l ?? 'a product'}`,
  add_to_cart: (_p, l) => `Added ${l ?? 'an item'} to the bag`,
  begin_checkout: () => 'Started checkout',
  purchase: () => 'Placed an order',
};

export async function liveSnapshot(db: Db) {
  const [sessions, feed] = await Promise.all([
    db.execute(sql`select last_path as path, device, source from visitor_sessions where last_seen > now() - interval '2 minutes'`),
    db.execute(sql`select e.type, e.path, e.label, e.created_at as at, s.device, s.source
      from analytics_events e join visitor_sessions s on s.id = e.session_id order by e.id desc limit 12`),
  ]);
  const live = rowsOf<{ path: string; device: string; source: string }>(sessions);
  const tally = (key: 'path' | 'device') => {
    const m = new Map<string, number>();
    for (const r of live) m.set(r[key], (m.get(r[key]) ?? 0) + 1);
    return [...m].map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n);
  };
  return {
    now: live.length,
    pages: tally('path').slice(0, 5),
    devices: tally('device'),
    feed: rowsOf<{ type: string; path: string; label: string | null; at: Date | string; device: string; source: string }>(feed).map((r) => ({
      text: (FEED[r.type] ?? (() => r.type))(r.path, r.label), at: new Date(r.at).toISOString(), device: r.device, source: r.source,
    })),
    at: new Date().toISOString(),
  };
}

type Row = Record<string, unknown>;
const num = (v: unknown) => Number(v ?? 0);
const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);
const hourLabel = (h: number) => `${((h + 11) % 12) + 1}${h < 12 ? 'am' : 'pm'}`;

export async function intelligence(db: Db) {
  const [t, trend, hourly, funnel, sources, devices, products, leadAgg, leadList, google] = await Promise.all([
    db.execute(sql`select count(distinct visitor_id)::int visitors, count(*)::int sessions, coalesce(sum(pageviews),0)::int pageviews,
        count(*) filter (where pageviews <= 1)::int bounces, coalesce(avg(extract(epoch from last_seen - first_seen)),0)::int avg_sec,
        count(distinct visitor_id) filter (where is_new)::int new_visitors
      from visitor_sessions where first_seen >= ${TODAY}`),
    db.execute(sql`select to_char(g.d, 'YYYY-MM-DD') as day, count(distinct v.visitor_id)::int n
      from generate_series(((now() at time zone ${IST})::date - 13)::timestamp, (now() at time zone ${IST})::date::timestamp, interval '1 day') g(d)
      left join visitor_sessions v on (v.first_seen at time zone ${IST})::date = g.d::date group by g.d order by g.d`),
    db.execute(sql`select extract(hour from first_seen at time zone ${IST})::int h, count(distinct visitor_id)::int n
      from visitor_sessions where first_seen >= ${TODAY} group by 1`),
    db.execute(sql`select type, count(distinct session_id)::int n from analytics_events
      where created_at >= ${TODAY} and type in ('view_product','add_to_cart','begin_checkout','purchase') group by type`),
    db.execute(sql`select source name, count(*)::int n from visitor_sessions where first_seen >= now() - interval '7 days' group by 1 order by 2 desc limit 8`),
    db.execute(sql`select device name, count(*)::int n from visitor_sessions where first_seen >= now() - interval '7 days' group by 1 order by 2 desc`),
    db.execute(sql`select pid, max(label) label, count(*) filter (where type = 'view_product')::int views, count(*) filter (where type = 'add_to_cart')::int adds
      from analytics_events where created_at >= now() - interval '7 days' and pid is not null group by pid order by views desc, adds desc limit 6`),
    db.execute(sql`with l as (select *, (converted_at is not null or exists (select 1 from orders o where o.contact_phone = '+91' || leads.phone
          and o.status not in ('cancelled','pending_payment'))) as conv from leads)
      select count(*)::int total, count(*) filter (where created_at >= ${TODAY})::int today, count(*) filter (where created_at >= now() - interval '7 days')::int week,
        count(*) filter (where conv)::int converted, count(*) filter (where conv and updated_at >= ${TODAY})::int converted_today from l`),
    db.execute(sql`select l.name, l.phone, l.via, l.created_at as at, (l.converted_at is not null or exists (select 1 from orders o
        where o.contact_phone = '+91' || l.phone and o.status not in ('cancelled','pending_payment'))) conv
      from leads l order by l.created_at desc limit 12`),
    db.execute(sql`select count(*)::int n from customers where google_sub is not null and created_at >= ${TODAY}`),
  ]);

  const today = rowsOf<Row>(t)[0] ?? {};
  const visitors = num(today.visitors), sessions = num(today.sessions), pageviews = num(today.pageviews);
  const bounceRate = pct(num(today.bounces), sessions);
  const newVisitors = num(today.new_visitors);
  const returning = Math.max(visitors - newVisitors, 0);

  const days = rowsOf<{ day: string; n: number }>(trend).map((r) => ({ day: r.day, n: num(r.n) }));
  const yesterday = days.length > 1 ? days[days.length - 2]!.n : 0;

  const hours = Array.from({ length: 24 }, (_, h) => ({ h, n: 0 }));
  for (const r of rowsOf<{ h: number; n: number }>(hourly)) { const slot = hours[num(r.h)]; if (slot) slot.n = num(r.n); }
  const istHour = Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hour12: false, timeZone: 'Asia/Kolkata' }).format(new Date())) % 24;

  const f = new Map(rowsOf<{ type: string; n: number }>(funnel).map((r) => [r.type, num(r.n)]));
  const funnelRows = [
    { key: 'visit', label: 'Visited the site', n: sessions },
    { key: 'view_product', label: 'Looked at a product', n: f.get('view_product') ?? 0 },
    { key: 'add_to_cart', label: 'Added to bag', n: f.get('add_to_cart') ?? 0 },
    { key: 'begin_checkout', label: 'Started checkout', n: f.get('begin_checkout') ?? 0 },
    { key: 'purchase', label: 'Placed an order', n: f.get('purchase') ?? 0 },
  ];

  const src = rowsOf<{ name: string; n: number }>(sources).map((r) => ({ name: r.name, n: num(r.n) }));
  const dev = rowsOf<{ name: string; n: number }>(devices).map((r) => ({ name: r.name, n: num(r.n) }));
  const prods = rowsOf<{ pid: string; label: string | null; views: number; adds: number }>(products).map((r) => ({ pid: r.pid, label: r.label ?? r.pid, views: num(r.views), adds: num(r.adds) }));
  const la = rowsOf<Row>(leadAgg)[0] ?? {};
  const leadStats = { total: num(la.total), today: num(la.today), week: num(la.week), converted: num(la.converted), convertedToday: num(la.converted_today) };
  const leadRows = rowsOf<{ name: string; phone: string; via: string; at: Date | string; conv: boolean }>(leadList)
    .map((r) => ({ name: r.name || 'Not given', phone: r.phone, via: r.via, at: new Date(r.at).toISOString(), converted: !!r.conv }));
  const googleToday = num(rowsOf<Row>(google)[0]?.n);

  return {
    today: { visitors, sessions, pageviews, bounceRate, avgSeconds: num(today.avg_sec), newVisitors, returning, yesterday },
    days, hours, istHour, funnel: funnelRows, sources: src, devices: dev, products: prods,
    leads: leadStats, leadRows, googleToday,
    brief: brief({ visitors, yesterday, hours, funnelRows, src, dev, prods, leadRows, returning, sessions }),
  };
}

type BriefIn = {
  visitors: number; yesterday: number; hours: { h: number; n: number }[]; funnelRows: { key: string; n: number }[];
  src: { name: string; n: number }[]; dev: { name: string; n: number }[]; prods: { label: string; views: number; adds: number }[];
  leadRows: { name: string; converted: boolean }[]; returning: number; sessions: number;
};

/** Plain-language observations for the owner. Rule-based, so it is free, instant and never makes things up. */
function brief(b: BriefIn): string[] {
  const out: string[] = [];
  if (b.visitors === 0) return ['No visitors counted yet today. Share the site link on Instagram or WhatsApp and this page fills in within a minute.'];
  if (b.yesterday > 0) {
    const d = pct(Math.abs(b.visitors - b.yesterday), b.yesterday);
    out.push(b.visitors >= b.yesterday ? `Visitors are ${d}% above yesterday's total so far.` : `Visitors are ${d}% below yesterday's total so far, with the day still running.`);
  }
  const peak = [...b.hours].sort((x, y) => y.n - x.n)[0];
  if (peak && peak.n > 0) out.push(`Busiest hour today was ${hourLabel(peak.h)}, with ${peak.n} ${peak.n === 1 ? 'visitor' : 'visitors'}. Post new looks just before then.`);
  const v = b.funnelRows.find((r) => r.key === 'view_product')?.n ?? 0;
  const a = b.funnelRows.find((r) => r.key === 'add_to_cart')?.n ?? 0;
  const c = b.funnelRows.find((r) => r.key === 'begin_checkout')?.n ?? 0;
  if (a > 0 && c < a) out.push(`${a - c} of ${a} shoppers who filled their bag left before checkout. A WhatsApp nudge or a free-shipping note can win them back.`);
  else if (v >= 5 && a === 0) out.push(`${v} people looked at products but nobody added one to the bag. Check prices and the add-to-bag button on mobile.`);
  const top = b.src[0];
  if (top && b.sessions >= 3) out.push(`${top.name} brings the most visits this week (${pct(top.n, b.src.reduce((s, x) => s + x.n, 0))}%).`);
  const mob = b.dev.find((d) => d.name === 'mobile');
  if (mob) { const share = pct(mob.n, b.dev.reduce((s, x) => s + x.n, 0)); if (share >= 60) out.push(`${share}% of visits are on phones, so check every new product photo on a phone first.`); }
  const hot = b.prods.find((p) => p.views >= 5 && p.adds === 0);
  if (hot) out.push(`${hot.label} gets looked at (${hot.views} views) but never added to the bag. Its price, photos or size details may need work.`);
  const open = b.leadRows.filter((l) => !l.converted).length;
  if (open > 0) out.push(`${open} ${open === 1 ? 'person has' : 'people have'} left a number and not ordered yet. Message them today while the interest is fresh.`);
  if (b.returning > 0) out.push(`${pct(b.returning, b.visitors)}% of today's visitors are returning, which usually means they are comparing and close to buying.`);
  return out.slice(0, 6);
}

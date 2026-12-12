import { sql } from 'drizzle-orm';
import type { Db } from '@/db/client';
import type { CorbelData, CorbelOrder } from '@/components/ui/corbel-sales-dashboard';
import { rowsOf } from '@/lib/sql-rows';
import { liveSnapshot } from './analytics';

const IST = sql`'Asia/Kolkata'`;
const SOLD = sql`o.status not in ('pending_payment','cancelled','returned')`;
const hueOf = (s: string) => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || 'SD';
const growth = (cur: number, prev: number) => (prev > 0 ? (cur - prev) / prev : cur > 0 ? 1 : 0);
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
const zeros = (n: number) => Array.from({ length: n }, () => 0);

type UiStatus = CorbelOrder['status'];
const UI: Record<string, UiStatus | undefined> = {
  pending_payment: 'pending', placed: 'pending', confirmed: 'paid', packed: 'packed', shipped: 'shipped', delivered: 'delivered', closed: 'delivered', return_requested: 'delivered',
};

export async function corbelData(db: Db, ownerName: string, ownerEmail: string): Promise<CorbelData> {
  const nowRow = rowsOf<{ y: number; m: number }>(await db.execute(sql`select extract(year from now() at time zone ${IST})::int as y, extract(month from now() at time zone ${IST})::int - 1 as m`))[0]!;
  const year = Number(nowRow.y), month = Number(nowRow.m);

  const [monthly, mtd, sessions, heatRows, devices, orderRows, itemRows, eventRows, adminRows, live] = await Promise.all([
    db.execute(sql`select extract(year from o.created_at at time zone ${IST})::int as y, extract(month from o.created_at at time zone ${IST})::int as m, sum(o.total_paise)::bigint as paise
      from orders o where ${SOLD} and o.created_at >= make_timestamptz(${year - 1}, 1, 1, 0, 0, 0, 'Asia/Kolkata') group by 1, 2`),
    db.execute(sql`with b as (select date_trunc('month', now() at time zone ${IST}) as ms, now() at time zone ${IST} as nw)
      select coalesce(sum(o.total_paise) filter (where l >= ms), 0)::bigint as cur_paise, count(*) filter (where l >= ms)::int as cur_n,
        coalesce(sum(o.total_paise) filter (where l >= ms - interval '1 month' and l < nw - interval '1 month'), 0)::bigint as prev_paise,
        count(*) filter (where l >= ms - interval '1 month' and l < nw - interval '1 month')::int as prev_n,
        coalesce(sum(u.q) filter (where l >= ms), 0)::int as cur_units, coalesce(sum(u.q) filter (where l >= ms - interval '1 month' and l < nw - interval '1 month'), 0)::int as prev_units
      from b, (select o.id, o.total_paise, o.status, o.created_at at time zone ${IST} as l from orders o where ${SOLD}) o
      left join (select order_id, sum(qty)::int as q from order_items group by order_id) u on u.order_id = o.id`),
    db.execute(sql`with b as (select date_trunc('month', now() at time zone ${IST}) as ms, now() at time zone ${IST} as nw)
      select count(*) filter (where first_seen at time zone ${IST} >= ms)::int as cur, count(*) filter (where first_seen at time zone ${IST} >= ms - interval '1 month' and first_seen at time zone ${IST} < nw - interval '1 month')::int as prev from b, visitor_sessions`),
    db.execute(sql`select extract(isodow from first_seen at time zone ${IST})::int as d,
        case when extract(hour from first_seen at time zone ${IST}) < 8 then 0 when extract(hour from first_seen at time zone ${IST}) < 12 then 1 when extract(hour from first_seen at time zone ${IST}) < 16 then 2 else 3 end as p, count(*)::int as n
      from visitor_sessions where first_seen > now() - interval '28 days' group by 1, 2`),
    db.execute(sql`select device, count(*) filter (where first_seen > now() - interval '30 days')::int as cur, count(*) filter (where first_seen <= now() - interval '30 days' and first_seen > now() - interval '60 days')::int as prev from visitor_sessions group by device`),
    db.execute(sql`select o.id, o.number, o.status, o.payment_method, o.total_paise, o.shipping_paise, o.address, o.created_at, c.name as cname,
        extract(epoch from now() - o.created_at) / 60 as mins from orders o join customers c on c.id = o.customer_id
      where o.status not in ('cancelled','returned') order by o.created_at desc limit 60`),
    db.execute(sql`select i.order_id, i.name, i.qty, i.unit_price_paise from order_items i where i.order_id in (select id from orders where status not in ('cancelled','returned') order by created_at desc limit 60)`),
    db.execute(sql`select e.order_id, e.to_status, e.actor_type, extract(epoch from now() - e.created_at) / 60 as mins from order_events e where e.order_id in (select id from orders order by created_at desc limit 60) order by e.created_at`),
    db.execute(sql`select name from admin_users where active order by created_at limit 5`),
    liveSnapshot(db).catch(() => ({ now: 0 })),
  ]);

  // ── monthly revenue, in ₹ thousands, this year and last
  const cur = zeros(12), prev = zeros(12);
  for (const r of rowsOf<{ y: number; m: number; paise: string | number }>(monthly)) {
    const v = Math.round(Number(r.paise) / 100 / 100) / 10;
    (Number(r.y) === year ? cur : prev)[Number(r.m) - 1] = v;
  }

  // ── headline numbers (month to date, against the same stretch of last month)
  const t = rowsOf<Record<string, string | number>>(mtd)[0] ?? {};
  const s = rowsOf<{ cur: number; prev: number }>(sessions)[0] ?? { cur: 0, prev: 0 };
  const active = Number(t.cur_paise ?? 0) / 100, activePrev = Number(t.prev_paise ?? 0) / 100;
  const orderN = Number(t.cur_n ?? 0), orderPrevN = Number(t.prev_n ?? 0);
  const units = Number(t.cur_units ?? 0), unitsPrev = Number(t.prev_units ?? 0);
  const conv = Number(s.cur) > 0 ? orderN / Number(s.cur) : 0, convPrev = Number(s.prev) > 0 ? orderPrevN / Number(s.prev) : 0;
  const activeD = growth(active, activePrev), unitsD = growth(units, unitsPrev);
  const score = clamp(Math.round(50 + 30 * Math.tanh(activeD) + 20 * Math.tanh(unitsD)), 0, 100);
  const note: [string, string] = active === 0 && activePrev === 0
    ? ['No sales yet this month', 'The score fills in once orders come through.']
    : activeD >= 0 ? ['Ahead of last month', 'Sales so far are above the same days last month.'] : ['Behind last month', 'Sales so far are below the same days last month.'];
  const online = { active, activeD, units, unitsD, conv, convD: conv - convPrev, score, scoreD: 0, note };
  const store = { active: 0, activeD: 0, units: 0, unitsD: 0, conv: 0, convD: 0, score: 0, scoreD: 0, note: ['No in-store sales', 'Sopanam sells online only for now.'] as [string, string] };

  // ── visits: day of week × time of day
  const heatOnline = [zeros(7), zeros(7), zeros(7), zeros(7)];
  for (const r of rowsOf<{ d: number; p: number; n: number }>(heatRows)) heatOnline[Number(r.p)]![Number(r.d) - 1] = Number(r.n);
  const heatStore = [zeros(7), zeros(7), zeros(7), zeros(7)];

  const dev = rowsOf<{ device: string; cur: number; prev: number }>(devices);
  const dTotal = dev.reduce((a, r) => a + Number(r.cur), 0), dPrev = dev.reduce((a, r) => a + Number(r.prev), 0);
  const label = (d: string) => (d === 'mobile' ? 'Mobile' : d === 'tablet' ? 'Tablet' : 'Desktop');
  const parts = ['mobile', 'desktop', 'tablet'].map((d) => ({ label: label(d), value: Number(dev.find((r) => r.device === d)?.cur ?? 0) }));
  const visitsOnline = { total: dTotal, delta: growth(dTotal, dPrev), label: 'Website visits', parts };

  // ── orders
  const items = new Map<string, { name: string; qty: number; price: number; hue: number }[]>();
  for (const r of rowsOf<{ order_id: string; name: string; qty: number; unit_price_paise: number }>(itemRows)) {
    const a = items.get(r.order_id) ?? [];
    a.push({ name: r.name, qty: Number(r.qty), price: Number(r.unit_price_paise) / 100, hue: hueOf(r.name) });
    items.set(r.order_id, a);
  }
  const events = new Map<string, { status: UiStatus; ago: number; by: string }[]>();
  for (const r of rowsOf<{ order_id: string; to_status: string; actor_type: string; mins: number }>(eventRows)) {
    const st = UI[r.to_status];
    if (!st) continue;
    const a = events.get(r.order_id) ?? [];
    if (a[a.length - 1]?.status === st) continue;
    a.push({ status: st, ago: Number(r.mins), by: r.actor_type === 'admin' ? 'Team' : r.actor_type === 'customer' ? 'Checkout' : 'Payment' });
    events.set(r.order_id, a);
  }
  const orders: CorbelOrder[] = [];
  for (const r of rowsOf<{ id: string; number: string; status: string; payment_method: string; total_paise: number; shipping_paise: number; address: { line1?: string; city?: string; state?: string; pincode?: string }; cname: string; mins: number }>(orderRows)) {
    const status = UI[r.status];
    if (!status) continue;
    const a = r.address ?? {};
    const city = [a.city, a.state].filter(Boolean).join(', ');
    orders.push({
      id: r.number, customer: r.cname || 'Customer', city, hue: hueOf(r.cname || r.number), channel: 'online',
      payment: r.payment_method === 'cod' ? 'Cash on delivery' : 'Online', status, placed: Number(r.mins),
      lines: items.get(r.id) ?? [], address: [a.line1, a.city, a.pincode].filter(Boolean).join(', '),
      history: events.get(r.id)?.length ? events.get(r.id)! : [{ status, ago: Number(r.mins), by: 'Checkout' }],
      total: Number(r.total_paise) / 100, shipping: Number(r.shipping_paise) / 100,
    });
  }

  const notices = orders.slice(0, 4).map((o, i) => ({ id: `n${i + 1}`, kind: 'order' as const, text: `New order ${o.id} from ${o.customer}`, ago: o.placed }));
  const team = rowsOf<{ name: string }>(adminRows).map((r) => ({ initials: initials(r.name), name: r.name, hue: hueOf(r.name) }));

  return {
    year, month,
    rev: { online: { cur, prev }, store: { cur: zeros(12), prev: zeros(12) } },
    aov: { all: orderN ? active / orderN : 0, online: orderN ? active / orderN : 0, store: 0 },
    heat: { online: heatOnline, store: heatStore },
    visits: { all: visitsOnline, online: visitsOnline, store: { total: 0, delta: 0, label: 'Store footfall', parts: [{ label: 'Walk-in', value: 0 }, { label: 'Click & collect', value: 0 }, { label: 'Appointments', value: 0 }] } },
    kpi: { all: online, online, store },
    unitTarget: { all: 100, online: 100, store: 100 },
    orders, notices, team, live: (live as { now: number }).now,
    ownerEmail, subtitle: 'Sarees and accessories',
  };
}

const zeroNumbers = <T,>(x: T): T =>
  typeof x === 'number' ? (0 as T)
    : Array.isArray(x) ? (x.map(zeroNumbers) as T)
    : x && typeof x === 'object' ? (Object.fromEntries(Object.entries(x).map(([k, v]) => [k, zeroNumbers(v)])) as T)
    : x;

/** For roles without reports access: the same shape, with every sales and traffic figure zeroed. */
export function withoutReports(d: CorbelData): CorbelData {
  return { ...d, rev: zeroNumbers(d.rev), aov: zeroNumbers(d.aov), heat: zeroNumbers(d.heat), visits: zeroNumbers(d.visits), kpi: zeroNumbers(d.kpi) };
}

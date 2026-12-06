import Link from 'next/link';
import { db } from '@/db/client';
import { requireAdmin } from '@/admin/session';
import { inr } from '@/admin/format';
import { dashboard } from '@/services/admin-misc';
import { Badge, Flash, Head, one, type SP } from '../ui';

export const dynamic = 'force-dynamic';

const W = 600;
const H = 170;

/** Daily sales as a staircase: each day is one step, which is the idea behind the name "sopanam". */
function Staircase({ series }: { series: { day: string; totalPaise: number }[] }) {
  const max = Math.max(1, ...series.map((s) => s.totalPaise));
  const w = W / Math.max(1, series.length);
  const y = (v: number) => H - 6 - (v / max) * (H - 30);
  let line = '';
  series.forEach((s, i) => { line += `${i === 0 ? 'M' : 'L'}${(i * w).toFixed(1)},${y(s.totalPaise).toFixed(1)} L${((i + 1) * w).toFixed(1)},${y(s.totalPaise).toFixed(1)} `; });
  const area = `${line}L${W},${H} L0,${H} Z`;
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Daily sales for the last 14 days, drawn as steps">
      <defs><linearGradient id="zari" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style={{ stopColor: "var(--cb-primary)" }} stopOpacity=".34" /><stop offset="1" style={{ stopColor: "var(--cb-primary)" }} stopOpacity=".04" /></linearGradient></defs>
      <line className="base" x1="0" y1={H - 0.5} x2={W} y2={H - 0.5} />
      {series.every((x) => x.totalPaise === 0) ? <path className="ghost" d={`M0,${H - 6} H${W * 0.16} V${H - 40} H${W * 0.34} V${H - 74} H${W * 0.52} V${H - 108} H${W * 0.7} V${H - 142} H${W}`} /> : null}
      <g className="reveal"><path className="fill" d={area} /><path className="line" d={line} /></g>
    </svg>
  );
}

export default async function Dashboard({ searchParams }: { searchParams: SP }) {
  const ctx = await requireAdmin('reports.read');
  const sp = await searchParams;
  const d = await dashboard(db(), ctx);
  const attention = d.refundPending.length + d.returnRequests.length + d.mismatches.length + d.lowStock.length;
  const open = (d.byStatus.placed ?? 0) + (d.byStatus.confirmed ?? 0) + (d.byStatus.packed ?? 0);
  const hour = Number(new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', hour12: false }));
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const today = new Date().toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'long', day: 'numeric', month: 'long' });
  const total14 = d.series.reduce((a, s) => a + s.totalPaise, 0);
  const max = Math.max(...d.series.map((s) => s.totalPaise));

  return (
    <>
      <Head title={greeting} sub={`${today}. Sales are counted from placed orders, in Indian time.`}>
        <Link className="btn ghost sm" href="/" target="_blank">View the store</Link>
        <Link className="btn sm" href="/admin/catalog">Add a saree</Link>
      </Head>
      <Flash ok={one(sp.ok)} err={one(sp.err)} />

      <div className="ledger">
        <div><div className="l">Today</div><div className="n">{inr(d.todayPaise)}</div><div className="s">{d.todayOrders} {d.todayOrders === 1 ? 'order' : 'orders'}</div></div>
        <div><div className="l">Last 7 days</div><div className="n">{inr(d.weekPaise)}</div><div className="s">Rolling week</div></div>
        <div><div className="l">Last 30 days</div><div className="n">{inr(d.monthPaise)}</div><div className="s">{d.monthOrders} {d.monthOrders === 1 ? 'order' : 'orders'}</div></div>
        <div className={open > 0 ? 'hot' : undefined}><div className="l">Waiting to be sent</div><div className="n">{open}</div><div className="s"><Link href="/admin/orders?status=open">{open > 0 ? 'Open these orders' : 'See all orders'}</Link></div></div>
      </div>

      <div className="grid gmain">
        <div className="card">
          <h2>Sales, last 14 days</h2>
          <div className="chartwrap">
            <Staircase series={d.series} />
            {total14 === 0 ? <div className="chartnote">No sales yet. Each day with an order adds a step here.</div> : null}
          </div>
          <div className="axis"><span>{d.series[0]?.day}</span>{total14 > 0 ? <span>Best day {inr(max)}</span> : null}<span>{d.series.at(-1)?.day}</span></div>
        </div>

        <div className="stack">
          <div className="card">
            <h2>Needs your attention{attention === 0 ? '' : ` (${attention})`}</h2>
            {attention === 0 ? (
              <div className="ok-line"><i><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 5 5 9-10" /></svg></i>Nothing is waiting on you.</div>
            ) : (
              <ul className="attn">
                {d.refundPending.map((o) => <li key={`r${o.id}`}><span className="m" /><Badge v="refund_pending" /><Link href={`/admin/orders/${o.id}`}>{o.number}</Link><span className="mute">Refund owed {inr(o.total)}</span></li>)}
                {d.returnRequests.map((o) => <li key={`q${o.id}`}><span className="m" /><Badge v="return_requested" /><Link href={`/admin/orders/${o.id}`}>{o.number}</Link><span className="mute">Customer asked to return</span></li>)}
                {d.mismatches.map((o) => <li key={`m${o.id}`}><span className="m" /><span className="badge b-failed">Check payment</span><Link href={`/admin/orders/${o.id}`}>{o.number}</Link><span className="bad">Amount paid did not match</span></li>)}
                {d.lowStock.map((p) => <li key={p.kind + p.id}><span className="m" /><span className="badge b-draft">Low stock</span><Link href={`/admin/catalog/${p.kind}/${p.id}`}>{p.name}</Link><span className="mute">{p.stock} left</span></li>)}
              </ul>
            )}
          </div>
          <div className="card">
            <h2>Best-selling sarees</h2>
            {d.topSarees.length === 0 ? <div className="mute">Your top five sarees from the last 30 days will be ranked here once orders come in.</div> : <table className="rank"><tbody>{d.topSarees.map((s) => <tr key={s.id}><td><Link href={`/admin/catalog/saree/${s.id}`}>{s.name}</Link></td><td className="r">{s.units} sold</td><td className="r">{inr(s.revenue)}</td></tr>)}</tbody></table>}
          </div>
        </div>
      </div>
    </>
  );
}

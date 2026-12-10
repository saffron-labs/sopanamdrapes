import { db } from '@/db/client';
import { requireAdmin } from '@/admin/session';
import { intelligence, liveSnapshot } from '@/services/analytics';
import { Head } from '../../ui';
import { LivePanel } from './live-panel';
import { Steps } from './steps';

export const dynamic = 'force-dynamic';

const mins = (s: number) => (s < 60 ? `${s} sec` : `${Math.floor(s / 60)} min ${s % 60} sec`);
const hr = (h: number) => `${((h + 11) % 12) + 1}${h < 12 ? 'am' : 'pm'}`;
const short = (d: string) => new Date(`${d}T00:00:00+05:30`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });
const ago = (iso: string) => new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const pc = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);

export default async function IntelligenceRoom() {
  await requireAdmin('reports.read');
  const d = db();
  const [live, data] = await Promise.all([liveSnapshot(d), intelligence(d)]);
  const t = data.today;
  const top = data.funnel[0]?.n ?? 0;
  const maxHour = Math.max(1, ...data.hours.map((h) => h.n));
  const srcTotal = data.sources.reduce((s, x) => s + x.n, 0);
  const devTotal = data.devices.reduce((s, x) => s + x.n, 0);
  const newShare = pc(t.newVisitors, t.visitors);

  return (
    <>
      <Head title="Intelligence room" sub="Who is on the site, what they do, and who is ready to buy. Counted anonymously, in Indian time." />

      <LivePanel initial={live} />

      <div className="ledger">
        <div><div className="l">Visitors today</div><div className="n">{t.visitors}</div><div className="s">{t.yesterday > 0 ? `${t.yesterday} yesterday` : `${t.pageviews} pages viewed`}</div></div>
        <div><div className="l">Left a number today</div><div className="n">{data.leads.today}</div><div className="s">{data.leads.total} in total</div></div>
        <div className="hot"><div className="l">Became customers</div><div className="n">{data.leads.converted}</div><div className="s">{data.leads.total > 0 ? `${pc(data.leads.converted, data.leads.total)}% of everyone who left a number` : 'Of everyone who left a number'}</div></div>
        <div><div className="l">Signed in with Google</div><div className="n">{data.googleToday}</div><div className="s">New accounts today</div></div>
      </div>

      <div className="card brief">
        <h2>Owner&apos;s brief</h2>
        <ul>{data.brief.map((b) => <li key={b}>{b}</li>)}</ul>
      </div>

      <div className="grid gmain">
        <div className="card">
          <h2>From first look to order, today</h2>
          {top === 0 ? <div className="mute">Today&apos;s visits will line up here, from the first look to the order.</div> : (
            <ol className="funnel">
              {data.funnel.map((f, i) => {
                const prev = i === 0 ? top : data.funnel[i - 1]!.n;
                return (
                  <li key={f.key}>
                    <div className="fl"><span>{f.label}</span><b>{f.n}</b></div>
                    <div className="fbar"><i className={i === data.funnel.length - 1 ? 'last' : undefined} style={{ width: `${Math.max(f.n > 0 ? 2 : 0, pc(f.n, top))}%` }} /></div>
                    {i > 0 && prev > 0 ? <div className="fs">{pc(f.n, prev)}% of the step before</div> : null}
                  </li>
                );
              })}
            </ol>
          )}
        </div>
        <div className="stack">
          <div className="card">
            <h2>Today at a glance</h2>
            <dl className="facts">
              <div><dt>Visits</dt><dd>{t.sessions}</dd></div>
              <div><dt>Left after one page</dt><dd>{t.bounceRate}%</dd></div>
              <div><dt>Average stay</dt><dd>{t.sessions ? mins(t.avgSeconds) : 'None yet'}</dd></div>
              <div><dt>First-time visitors</dt><dd>{t.newVisitors} ({newShare}%)</dd></div>
              <div><dt>Coming back</dt><dd>{t.returning}</dd></div>
            </dl>
          </div>
        </div>
      </div>

      <div className="grid g2 gap-top">
        <div className="card">
          <h2>When people visit, today</h2>
          <div className="hours" role="img" aria-label="Visitors for each hour of today">
            {data.hours.map((h) => (
              <div key={h.h} className={`hb${h.h === data.istHour ? ' now' : ''}`} title={`${hr(h.h)}: ${h.n}`}>
                <i style={{ height: `${Math.max(h.n > 0 ? 4 : 1, (h.n / maxHour) * 100)}%` }} />
                {h.h % 6 === 0 ? <span>{hr(h.h)}</span> : null}
              </div>
            ))}
          </div>
        </div>
        <div className="card">
          <h2>Visitors, last 14 days</h2>
          <Steps values={data.days.map((x) => x.n)} label="Visitors per day for the last 14 days, drawn as steps" />
          <div className="axis"><span>{short(data.days[0]!.day)}</span><span>{short(data.days.at(-1)!.day)}</span></div>
        </div>
      </div>

      <div className="grid g2 gap-top">
        <div className="card">
          <h2>Where visitors come from, last 7 days</h2>
          {data.sources.length === 0 ? <div className="mute">Sources appear once visits come in.</div> : (
            <ul className="bars">{data.sources.map((s) => <li key={s.name}><span>{s.name}</span><div><i style={{ width: `${pc(s.n, srcTotal)}%` }} /></div><b>{pc(s.n, srcTotal)}%</b></li>)}</ul>
          )}
          {data.devices.length > 0 ? <p className="mute small">{data.devices.map((s) => `${pc(s.n, devTotal)}% ${s.name}`).join(', ')}</p> : null}
        </div>
        <div className="card">
          <h2>Most looked-at sarees, last 7 days</h2>
          {data.products.length === 0 ? <div className="mute">Product views will be ranked here.</div> : (
            <table className="rank"><thead><tr><th>Saree</th><th className="r">Views</th><th className="r">Added to bag</th></tr></thead>
              <tbody>{data.products.map((p) => <tr key={p.pid}><td>{p.label}</td><td className="r">{p.views}</td><td className="r">{p.adds}</td></tr>)}</tbody></table>
          )}
        </div>
      </div>

      <div className="card gap-top">
        <h2>People who left their number</h2>
        {data.leadRows.length === 0 ? <div className="mute">When someone asks you to hold a saree or leaves a number at checkout, they will be listed here with a note on whether they went on to order.</div> : (
          <table><thead><tr><th>Name</th><th>Phone</th><th>Asked about</th><th>When</th><th>Status</th></tr></thead>
            <tbody>{data.leadRows.map((l) => (
              <tr key={l.phone}><td>{l.name}</td><td>+91 {l.phone}</td><td>{l.via}</td><td>{ago(l.at)}</td>
                <td>{l.converted ? <span className="badge b-paid">Ordered</span> : <span className="badge b-draft">Not yet</span>}</td></tr>
            ))}</tbody></table>
        )}
      </div>
    </>
  );
}

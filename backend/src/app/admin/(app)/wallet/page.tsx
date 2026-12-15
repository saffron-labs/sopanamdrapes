import { db } from '@/db/client';
import { requireAdmin } from '@/admin/session';
import { inrExact, when } from '@/admin/format';
import { monthStartIST, WALLET_LABEL, walletHistory, walletSummary } from '@/services/ai-wallet';
import { adjustAction, rechargeAction, walletPricesAction } from '../../wallet-actions';
import { Empty, Field, Flash, Head, one, Pager, type SP } from '../../ui';

export const dynamic = 'force-dynamic';

const rupees = (paise: number) => (paise / 100).toFixed(paise % 100 ? 2 : 0);
const signed = (paise: number) => `${paise > 0 ? '+' : paise < 0 ? '−' : ''}${inrExact(Math.abs(paise)).replace('.00', '')}`;
const plain = (paise: number) => inrExact(paise).replace('.00', '');

export default async function WalletPage({ searchParams }: { searchParams: SP }) {
  const ctx = await requireAdmin('catalog.write');
  const sp = await searchParams;
  const kind = one(sp.show);
  const page = Number(one(sp.page)) || 1;
  const d = db();
  const s = await walletSummary(d, ctx);
  const { rows, pages } = await walletHistory(d, ctx, { page, kind });
  const IST = 5.5 * 3600_000;
  const monthStart = new Date(monthStartIST().getTime() + IST);
  const month = `${monthStart.getUTCFullYear()}-${String(monthStart.getUTCMonth() + 1).padStart(2, '0')}`;
  const monthName = monthStart.toLocaleString('en-IN', { month: 'long', timeZone: 'UTC' });
  const low = s.balancePaise < s.lowPaise;
  const tab = (v: string, label: string) => <a className={`btn sm ${kind === v ? '' : 'ghost'}`} href={v ? `/admin/wallet?show=${v}` : '/admin/wallet'}>{label}</a>;

  return (
    <>
      <Head title="AI photo wallet" sub="Prepaid balance for AI saree and accessory photos. Each photo is paid for when it starts; if it fails, the money comes back.">
        <a className="btn ghost sm" href={`/admin/wallet/export?month=${month}`}>Download {monthName} statement</a>
      </Head>
      <Flash ok={one(sp.ok)} err={one(sp.err)} />
      {low ? <div className="flash err" role="alert">The wallet is {s.balancePaise <= 0 ? 'empty' : 'running low'}. {s.balancePaise < s.sareePhotoPaise ? 'AI photos cannot be made until it is recharged.' : `It has enough for about ${Math.floor(s.balancePaise / s.sareePhotoPaise)} saree photo${Math.floor(s.balancePaise / s.sareePhotoPaise) === 1 ? '' : 's'}.`} Contact Saffron Labs to recharge.</div> : null}

      <div className="ledger">
        <div><div className="l">Balance</div><div className="n">{plain(s.balancePaise)}</div><div className="s">about {Math.max(0, Math.floor(s.balancePaise / s.sareePhotoPaise))} saree photos</div></div>
        <div><div className="l">Used in {monthName}</div><div className="n">{plain(s.month.spentPaise - s.month.refundedPaise)}</div><div className="s">{s.month.photos} photo{s.month.photos === 1 ? '' : 's'}{s.month.refundedPaise ? `, ${plain(s.month.refundedPaise)} refunded` : ''}</div></div>
        <div><div className="l">Recharged in {monthName}</div><div className="n">{plain(s.month.rechargedPaise)}</div><div className="s">{s.pending ? `${s.pending} photo${s.pending === 1 ? '' : 's'} being made now` : 'Unused balance carries forward'}</div></div>
        <div><div className="l">Price per photo</div><div className="n" style={{ fontSize: 28 }}>{plain(s.sareePhotoPaise)}<span style={{ fontSize: 15, fontWeight: 600 }}> saree</span></div><div className="s">{plain(s.ornamentPhotoPaise)} per accessory photo, all inclusive</div></div>
      </div>

      {s.manager ? (
        <div className="grid g2" style={{ marginBottom: 20 }}>
          <form action={rechargeAction} className="card">
            <h2>Record a recharge</h2>
            <p className="sub" style={{ marginTop: -6 }}>Add the money once the shop&apos;s payment has reached Saffron Labs. Only you see this box.</p>
            <div className="row">
              <Field name="amount" label="Amount ₹"><input id="amount" name="amount" type="number" min="1" max="100000" step="1" required inputMode="numeric" /></Field>
              <Field name="note" label="Payment reference" hint="UPI ref or invoice no."><input id="note" name="note" maxLength={200} required /></Field>
            </div>
            <button className="btn" type="submit">Add to wallet</button>
          </form>
          <div className="card">
            <h2>Saffron Labs view</h2>
            <p className="sub" style={{ marginTop: -6 }}>Hidden from the shop.</p>
            <table><tbody>
              <tr><td>Charged to the shop in {monthName}</td><td className="r">{plain(s.month.spentPaise - s.month.refundedPaise)}</td></tr>
              <tr><td>Higgsfield cost in {monthName}</td><td className="r">${(s.month.costUsd ?? 0).toFixed(3)}</td></tr>
            </tbody></table>
            <form action={walletPricesAction} style={{ marginTop: 16 }}>
              <div className="row">
                <Field name="saree" label="₹ per saree photo"><input id="saree" name="saree" type="number" min="1" max="1000" step="0.5" required defaultValue={rupees(s.sareePhotoPaise)} /></Field>
                <Field name="ornament" label="₹ per accessory photo"><input id="ornament" name="ornament" type="number" min="1" max="1000" step="0.5" required defaultValue={rupees(s.ornamentPhotoPaise)} /></Field>
                <Field name="low" label="Warn below ₹"><input id="low" name="low" type="number" min="0" max="100000" step="1" required defaultValue={rupees(s.lowPaise)} /></Field>
              </div>
              <button className="btn ghost" type="submit">Save prices</button>
            </form>
            <details style={{ marginTop: 16 }}>
              <summary className="sub" style={{ cursor: 'pointer' }}>Correct the balance</summary>
              <form action={adjustAction} style={{ marginTop: 12 }}>
                <div className="row">
                  <Field name="adj-amount" label="Amount ₹" hint="negative takes money out"><input id="adj-amount" name="amount" type="number" min="-100000" max="100000" step="0.01" required /></Field>
                  <Field name="adj-note" label="Reason"><input id="adj-note" name="note" maxLength={200} required /></Field>
                </div>
                <button className="btn ghost" type="submit">Save correction</button>
              </form>
            </details>
          </div>
        </div>
      ) : null}

      <div className="card tablewrap">
        <div className="head" style={{ marginBottom: 12, alignItems: 'center' }}><h2 style={{ margin: 0 }}>History</h2><div className="actions" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>{tab('', 'Everything')}{tab('photos', 'Photos')}{tab('recharge', 'Recharges')}</div></div>
        {rows.length === 0 ? <Empty>{kind ? 'Nothing here yet.' : 'No recharges or photos yet. The wallet starts empty.'}</Empty> : (
          <table className="wtable">
            <thead><tr><th>When</th><th>What</th><th>Details</th><th className="r">Amount</th><th className="r">Balance</th>{s.manager ? <th className="r">Higgsfield</th> : null}</tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.id}>
                <td className="sub w-when" style={{ whiteSpace: 'nowrap' }}>{when(r.createdAt)}</td>
                <td className="w-what"><b>{WALLET_LABEL(r.kind, r.item)}</b></td>
                <td className="w-det">
                  {r.productId ? <a href={`/admin/catalog/${r.item === 'ornament' ? 'ornament' : 'saree'}/${r.productId}`}>{r.productId}</a> : null}
                  {r.label ? <span>{r.productId ? ' · ' : ''}{r.label}</span> : null}
                  {r.note ? <div className="sub">{r.note}</div> : null}
                  {r.kind !== 'refund' && r.createdBy !== 'system' ? <div className="sub">{r.createdBy}</div> : null}
                </td>
                <td className="r w-amt" style={{ color: r.amountPaise > 0 ? 'var(--cb-up)' : undefined, fontWeight: 700 }}>{signed(r.amountPaise)}</td>
                <td className="r w-bal"><span className="w-only">Balance </span>{plain(r.balancePaise)}</td>
                {s.manager ? <td className="r sub w-hf">{r.costUsd != null ? `$${r.costUsd.toFixed(4)}` : ''}</td> : null}
              </tr>))}
            </tbody>
          </table>)}
        <Pager base={kind ? `/admin/wallet?show=${kind}` : '/admin/wallet'} page={page} pages={pages} />
      </div>
    </>
  );
}

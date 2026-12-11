import Link from 'next/link';
import { db } from '@/db/client';
import { VIEW_KEYS, VIEW_LABELS } from '@/db/schema';
import { requireAdmin } from '@/admin/session';
import { can } from '@/lib/rbac';
import { fullViewOf, listIntakeDrafts, publishProblems } from '@/services/bulk-intake';
import { intakeCsvAction, intakeQueueAction } from '../../../intake-actions';
import { AiFillButton } from './ai-fill-button';
import { GenerateViews } from './generate-views';
import { listGenerations } from '@/services/view-generation';
import { Empty, Flash, Head, one, type SP } from '../../../ui';
import { BulkDrop } from './bulk-drop';

export const dynamic = 'force-dynamic';

const aiReady = () => !!(process.env.AI_GATEWAY_API_KEY || process.env.VERCEL || process.env.VERCEL_OIDC_TOKEN);

export default async function IntakePage({ searchParams }: { searchParams: SP }) {
  const ctx = await requireAdmin('catalog.write');
  const sp = await searchParams;
  const rows = await listIntakeDrafts(db(), ctx);
  const stockOk = can(ctx.role, 'stock.adjust');
  const ready = rows.filter((r) => publishProblems(r).length === 0).length;
  const gens = await listGenerations(db(), ctx, rows.map((r) => r.id));
  const genPending = gens.filter((g) => g.status === 'queued' || g.status === 'in_progress').length;
  const genOf = (id: string) => { const mine = gens.filter((g) => g.sareeId === id); return { running: mine.filter((g) => g.status === 'queued' || g.status === 'in_progress').length, ready: mine.filter((g) => g.status === 'ready').length }; };

  return (
    <>
      <Head title="New stock" sub="Drop photos, check what AI wrote, add price and stock, publish">
        <Link className="btn ghost" href="/admin/catalog?kind=saree">Back to catalogue</Link>
      </Head>
      <Flash ok={one(sp.ok)} err={one(sp.err)} />

      <BulkDrop aiReady={aiReady()} />

      <div className="card">
        <div className="bk-qhead">
          <h2 style={{ margin: 0 }}>Review queue <span className="sub">{rows.length} draft{rows.length === 1 ? '' : 's'} · {ready} ready to publish · hidden from the store until published</span></h2>
        </div>
        {rows.length === 0 ? <Empty>No drafts waiting. Upload some photos above.</Empty> : (
          <form action={intakeQueueAction}><input type="hidden" name="back" value="/admin/catalog/intake" />
            <div className="tablewrap">
              <table className="bk-queue">
                <thead><tr>
                  <th><span className="sr">Select</span></th><th>Styling Room views</th><th>Saree</th><th className="r">MRP ₹</th><th className="r">Off %</th><th className="r">Stock</th><th>Status</th>
                </tr></thead>
                <tbody>{rows.map((r) => {
                  const problems = publishProblems(r);
                  const shown = { ...r.views, model: fullViewOf(r) };
                  return (
                    <tr key={r.id}>
                      <td><input type="hidden" name="row" value={r.id} /><input type="checkbox" name="sel" value={r.id} aria-label={`Select ${r.id}`} /></td>
                      <td>
                        <div className="bk-slots">{VIEW_KEYS.map((k) => (
                          <span key={k} className={`bk-slot${shown[k] ? ' on' : ''}`} title={k === 'model' && !r.views.model && shown.model ? 'Full view (first photo, used until you choose one)' : VIEW_LABELS[k]}>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            {shown[k] ? <img src={shown[k]} alt={VIEW_LABELS[k]} loading="lazy" /> : <i>{VIEW_LABELS[k]}</i>}
                          </span>))}
                        </div>
                        <div className="sub">{r.images.length} photo{r.images.length === 1 ? '' : 's'} · {VIEW_KEYS.filter((k) => shown[k]).length} of 5 views</div>
                        {(() => { const g = genOf(r.id); return g.running || g.ready ? <div className="sub">{g.running ? `${g.running} being made by AI` : ''}{g.running && g.ready ? ' · ' : ''}{g.ready ? <Link href={`/admin/catalog/saree/${r.id}`}>{g.ready} AI photo{g.ready === 1 ? '' : 's'} to approve</Link> : null}</div> : null; })()}
                      </td>
                      <td style={{ minWidth: 240 }}>
                        <input name={`name.${r.id}`} defaultValue={r.name} maxLength={120} aria-label={`Name of ${r.id}`} className="bk-in" />
                        <div className="sub"><Link href={`/admin/catalog/saree/${r.id}`}>{r.id}</Link>{r.colour ? ` · ${r.colour}` : ''}{r.fabric ? ` · ${r.fabric}` : ''}{r.worlds.length ? ` · ${r.worlds.join(', ')}` : ''}</div>
                        {r.description ? <div className="sub bk-desc">{r.description}</div> : null}
                      </td>
                      <td className="r"><input name={`mrp.${r.id}`} type="number" min="1" step="1" inputMode="numeric" defaultValue={r.mrpPaise > 0 ? r.mrpPaise / 100 : ''} aria-label={`MRP of ${r.id}`} className="bk-in num" /></td>
                      <td className="r"><input name={`disc.${r.id}`} type="number" min="0" max="90" step="1" defaultValue={r.discountPercent} aria-label={`Discount of ${r.id}`} className="bk-in num sm" /></td>
                      <td className="r"><input name={`stock.${r.id}`} type="number" min="0" step="1" defaultValue={r.stock} disabled={!stockOk} aria-label={`Stock of ${r.id}`} className="bk-in num sm" /></td>
                      <td>
                        {r.intake.ai === 'failed' ? <span className="badge b-failed" title={r.intake.aiError}>AI failed</span>
                          : r.intake.ai === 'pending' ? <span className="badge b-draft">AI pending</span>
                            : r.intake.ai === 'done' ? <span className="badge b-active">AI filled</span> : null}
                        <div className="sub" style={{ marginTop: 4 }}>{problems.length ? `Needs: ${problems.join(', ')}` : 'Ready'}</div>
                        {r.intake.ai !== 'done' && r.images.length ? (
                          <AiFillButton id={r.id} />) : null}
                      </td>
                    </tr>);
                })}</tbody>
              </table>
            </div>
            <div className="bk-bar">
              <button className="btn ghost" type="submit" name="op" value="save">Save changes</button>
              <button className="btn" type="submit" name="op" value="publish">Save and publish selected</button>
              <button className="btn ghost" type="submit" name="op" value="remove">Move selected to Archived</button>
              <GenerateViews pending={genPending} label="Generate missing views for selected" />
              <span className="sub">Typed prices and stock are saved first. Anything missing a price, stock, photo or name stays in the queue.</span>
            </div>
          </form>)}
      </div>

      <form action={intakeCsvAction} className="card">
        <h2>Prices and stock from a sheet</h2>
        <p className="sub" style={{ marginTop: 0 }}>Upload a CSV (from Excel or Google Sheets: File → Download → CSV) with a header row. Match each row by <b>Code</b> (SA00012), <b>File</b> (the folder or photo name you uploaded) or <b>Name</b>, and give any of <b>MRP</b>, <b>Discount</b>, <b>Stock</b>. Example:</p>
        <pre className="bk-pre">File,MRP,Discount,Stock{'\n'}Maroon Banarasi,8999,10,12{'\n'}SA00014,4499,0,6</pre>
        <div className="actions"><input name="sheet" type="file" accept=".csv,text/csv" required aria-label="CSV file" style={{ maxWidth: 360 }} /><button className="btn sm" type="submit">Import sheet</button></div>
      </form>
    </>
  );
}

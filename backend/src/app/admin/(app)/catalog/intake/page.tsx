import Link from 'next/link';
import { db } from '@/db/client';
import { shopPagesOf, VIEW_KEYS, WORLDS } from '@/db/schema';
import { requireAdmin } from '@/admin/session';
import { can } from '@/lib/rbac';
import { fullViewOf, listIntakeDrafts, publishProblems } from '@/services/bulk-intake';
import { intakeCsvAction, intakeQueueAction } from '../../../intake-actions';
import { GenerateViews } from './generate-views';
import { SelectAll } from './select-all';
import { FESTIVAL_OPTIONS, PagesPicker } from './pages-picker';
import { festivalsOf } from '@/lib/festivals';
import { listGenerations } from '@/services/view-generation';
import { Empty, Flash, Head, one, type SP } from '../../../ui';
import { BulkDrop } from './bulk-drop';

export const dynamic = 'force-dynamic';

// Suggestions only: any fabric or colour can be typed.
const FABRICS = ['Kanjivaram silk', 'Banarasi silk', 'Kerala kasavu', 'Soft silk', 'Tussar silk', 'Pure silk', 'Cotton', 'Linen', 'Organza', 'Chiffon', 'Georgette', 'Crepe'];
const COLOURS = ['Maroon', 'Red', 'Gold', 'Cream', 'Off-white', 'Green', 'Bottle green', 'Blue', 'Navy', 'Peacock blue', 'Pink', 'Rani pink', 'Purple', 'Yellow', 'Mustard', 'Orange', 'Black', 'Grey', 'Silver', 'Beige'];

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
      <Head title="New stock" sub="One photo per saree: drop the photos, fill in the details, add the other photos, publish">
        <Link className="btn ghost" href="/admin/catalog?kind=saree">Back to catalogue</Link>
      </Head>
      <Flash ok={one(sp.ok)} err={one(sp.err)} />

      <ol className="bk-flow" aria-label="How it works">
        <li><b>1</b> Drop photos <span>one per saree, the file name is the saree name</span></li>
        <li><b>2</b> Fill in details <span>pages, price, stock: type in the list, set many at once, or use a sheet</span></li>
        <li><b>3</b> Add the other views <span>tick sarees and make them with AI, or upload your own</span></li>
        <li><b>4</b> Publish <span>ticked sarees with a price, stock and name go live</span></li>
      </ol>

      <BulkDrop />

      <div className="card">
        <div className="bk-qhead">
          <h2 style={{ margin: 0 }}><span className="bk-step">2</span> Drafts <span className="sub">{rows.length} draft{rows.length === 1 ? '' : 's'} · {ready} ready to publish · hidden from the store until published</span></h2>
          {rows.length ? <a className="btn ghost sm" href="/admin/catalog/intake/sheet">Download as sheet</a> : null}
        </div>
        {rows.length === 0 ? <Empty>No drafts waiting. Drop some photos above.</Empty> : (
          <form action={intakeQueueAction}><input type="hidden" name="back" value="/admin/catalog/intake" />
            {/* Pressing Enter in any box saves (the first submit button in a form is the one Enter presses). */}
            <button type="submit" name="op" value="save" className="sr" tabIndex={-1} aria-hidden="true">Save</button>
            <datalist id="bk-fabrics">{FABRICS.map((x) => <option key={x} value={x} />)}</datalist>
            <datalist id="bk-colours">{COLOURS.map((x) => <option key={x} value={x} />)}</datalist>

            <fieldset className="bk-set">
              <legend>Set on ticked sarees <span className="sub">fill only what you want to change, then press Apply</span></legend>
              <label>Fabric / type<input name="set.fabric" list="bk-fabrics" maxLength={80} className="bk-in" placeholder="e.g. Kanjivaram silk" /></label>
              <label>Colour<input name="set.colour" list="bk-colours" maxLength={60} className="bk-in" placeholder="e.g. Maroon" /></label>
              <div className="bk-lab">Shown on pages<PagesPicker name="set.worlds" label="Pages for the ticked sarees" empty="No change" /></div>
              <div className="bk-lab">Festival<PagesPicker name="set.festivals" label="Festivals for the ticked sarees" empty="No change" all="All festivals" options={FESTIVAL_OPTIONS} /></div>
              <label>Blouse<select name="set.blouse" className="bk-in" defaultValue=""><option value="">No change</option><option value="unstitched">Unstitched piece</option><option value="stitched">Stitched</option><option value="none">No blouse</option></select></label>
              <label>MRP ₹<input name="set.mrp" type="number" min="1" step="1" inputMode="numeric" className="bk-in num" /></label>
              <label>Off %<input name="set.disc" type="number" min="0" max="90" step="1" className="bk-in num sm" /></label>
              {stockOk ? <label>Stock<input name="set.stock" type="number" min="0" step="1" className="bk-in num sm" /></label> : null}
              <button className="btn sm" type="submit" name="op" value="bulk">Apply to ticked</button>
            </fieldset>

            <div className="bk-bar" style={{ marginTop: 4 }}><SelectAll count={rows.length} /></div>
            <div className="tablewrap">
              <table className="bk-queue">
                <thead><tr>
                  <th><span className="sr">Select</span></th><th>Photo</th><th>Name</th><th>Shown on</th><th>Festival</th><th>Colour</th><th>Fabric / type</th><th className="r">MRP ₹</th><th className="r">Off %</th><th className="r">Stock</th><th>Status</th>
                </tr></thead>
                <tbody>{rows.map((r) => {
                  const problems = publishProblems(r);
                  const main = fullViewOf(r);
                  const views = VIEW_KEYS.filter((k) => (k === 'model' ? main : r.views[k])).length;
                  const g = genOf(r.id);
                  return (
                    <tr key={r.id}>
                      <td><input type="hidden" name="row" value={r.id} /><input type="checkbox" name="sel" value={r.id} aria-label={`Tick ${r.id}`} /></td>
                      <td>
                        <Link href={`/admin/catalog/saree/${r.id}`} className="bk-thumb" title="Open to add or change photos">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          {main ? <img src={main} alt="" loading="lazy" /> : <i>No photo</i>}
                        </Link>
                      </td>
                      <td style={{ minWidth: 200 }}>
                        <input name={`name.${r.id}`} defaultValue={r.name.startsWith('New saree ') ? '' : r.name} placeholder="Saree name" maxLength={120} aria-label={`Name of ${r.id}`} className="bk-in" />
                        <div className="sub"><Link href={`/admin/catalog/saree/${r.id}`}>{r.id}</Link>{r.intake.source ? <span title="Uploaded file"> · {r.intake.source}</span> : null}</div>
                      </td>
                      <td><PagesPicker name={`worlds.${r.id}`} marker={`pages.${r.id}`} selected={shopPagesOf(r.worlds)} empty="Not on a page" label={`Pages for ${r.id}`} /></td>
                      <td><PagesPicker name={`festivals.${r.id}`} marker={`fests.${r.id}`} selected={festivalsOf(r.tags)} empty="None" all="All festivals" label={`Festivals for ${r.id}`} options={FESTIVAL_OPTIONS} /></td>
                      <td><input name={`colour.${r.id}`} defaultValue={r.colour} list="bk-colours" maxLength={60} aria-label={`Colour of ${r.id}`} className="bk-in md" /></td>
                      <td><input name={`fabric.${r.id}`} defaultValue={r.fabric} list="bk-fabrics" maxLength={80} aria-label={`Fabric of ${r.id}`} className="bk-in md" /></td>
                      <td className="r"><input name={`mrp.${r.id}`} type="number" min="1" step="1" inputMode="numeric" defaultValue={r.mrpPaise > 0 ? r.mrpPaise / 100 : ''} aria-label={`MRP of ${r.id}`} className="bk-in num" /></td>
                      <td className="r"><input name={`disc.${r.id}`} type="number" min="0" max="90" step="1" defaultValue={r.discountPercent} aria-label={`Discount of ${r.id}`} className="bk-in num sm" /></td>
                      <td className="r"><input name={`stock.${r.id}`} type="number" min="0" step="1" defaultValue={r.stock} disabled={!stockOk} aria-label={`Stock of ${r.id}`} className="bk-in num sm" /></td>
                      <td style={{ minWidth: 170 }}>
                        {problems.length ? <div className="bk-needs">{problems.map((p) => <span key={p} className="badge b-draft">{p.replace(/^add a |^add |^give it a /, 'No ')}</span>)}</div>
                          : <span className="badge b-active">Ready</span>}
                        <div className="sub" style={{ marginTop: 4 }}>
                          <Link href={`/admin/catalog/saree/${r.id}`}>{views} of 5 views</Link>
                          {g.running ? ` · ${g.running} being made` : ''}
                          {g.ready ? <> · <Link href={`/admin/catalog/saree/${r.id}`}>{g.ready} to approve</Link></> : null}
                        </div>
                      </td>
                    </tr>);
                })}</tbody>
              </table>
            </div>
            <div className="bk-bar">
              <button className="btn ghost" type="submit" name="op" value="save">Save changes</button>
              <GenerateViews pending={genPending} label="Make AI views for ticked" />
              <button className="btn" type="submit" name="op" value="publish">Save and publish ticked</button>
              <button className="btn ghost" type="submit" name="op" value="remove">Archive ticked</button>
            </div>
            <p className="sub" style={{ margin: 0 }}>Every button saves what you typed first. To use your own photos for a saree instead of AI, open it (click its photo) and upload into the view boxes. A ticked saree without a price, stock or name stays here when you publish.</p>
          </form>)}
      </div>

      <form action={intakeCsvAction} className="card">
        <h2>Fill details from a sheet</h2>
        <p className="sub" style={{ marginTop: 0 }}>For many sarees at once: press <b>Download as sheet</b> above, fill it in Excel or Google Sheets, save it as CSV (File → Download → CSV) and import it here. Rows are matched by <b>Code</b> (SA00012), <b>File</b> (the photo name you uploaded) or <b>Name</b>. Columns it reads: <b>Name</b>, <b>Colour</b>, <b>Fabric</b>, <b>Occasion</b> ({WORLDS.join(', ')}), <b>Blouse</b> (unstitched, stitched, none), <b>MRP</b>, <b>Discount</b>, <b>Stock</b>, <b>Description</b>. Blank cells are left as they are. Example:</p>
        <pre className="bk-pre">File,Name,Fabric,Colour,Occasion,MRP,Discount,Stock{'\n'}Maroon_Banarasi.jpg,Maroon Banarasi,Banarasi silk,Maroon,&quot;bridal, festive&quot;,8999,10,12{'\n'}IMG_2034.jpg,Green Kanchi Pattu,Kanjivaram silk,Green,festive,12499,0,4</pre>
        <div className="actions"><input name="sheet" type="file" accept=".csv,text/csv" required aria-label="CSV file" style={{ maxWidth: 360 }} /><button className="btn sm" type="submit">Import sheet</button></div>
      </form>
    </>
  );
}

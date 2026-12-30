import Link from 'next/link';
import { notFound } from 'next/navigation';
import { asc, eq } from 'drizzle-orm';
import { db } from '@/db/client';
import { isLookTarget, ornaments, SHOP_PAGES, shopPagesOf, SHOT_KEYS, SLOTS, VIEW_KEYS, VIEW_LABELS, type ViewKey } from '@/db/schema';
import { FESTIVALS, festivalsOf, otherTags } from '@/lib/festivals';
import { requireAdmin } from '@/admin/session';
import { can } from '@/lib/rbac';
import { ApiError } from '@/lib/errors';
import { label, toLocalInput, when } from '@/admin/format';
import { getProduct, type Kind } from '@/services/admin-catalog';
import { defaultLookAction, deleteProductsAction, productStatusAction, saveProductAction, stockAction } from '../../../../actions';
import { DeleteOne } from '../../delete-products';
import { SlotUpload } from './slot-upload';
import { PhotoZoom } from './photo-zoom';
import { GenerateShots, ShotPicker } from './ornament-photos';
import { shotDecisionAction, shotUploadAction } from '../../../../ornament-shot-actions';
import { listShotGenerations, shotLabel } from '@/services/ornament-shots';
import { autofillAction, generationDecisionAction, slotSetAction, slotUploadAction } from '../../../../intake-actions';
import { listGenerations } from '@/services/view-generation';
import { fullViewOf } from '@/services/bulk-intake';
import { LookSlots } from './look-slots';
import { LOOKS } from './look-labels';
import { getStylingLooks } from '@/services/styling-looks';
import { effectivePrice } from '@/lib/pricing';
import { ornamentPhoto } from '@/lib/ornament-photo';
import { GenerateViews } from '../../intake/generate-views';
import { ProductWizard } from '../../product-wizard';
import { Badge, Field, Flash, Head, one, type SP } from '../../../../ui';

export const dynamic = 'force-dynamic';

export default async function ProductPage({ params, searchParams }: { params: Promise<{ kind: string; id: string }>; searchParams: SP }) {
  const ctx = await requireAdmin('catalog.read');
  const { kind: k, id } = await params;
  if (k !== 'saree' && k !== 'ornament') notFound();
  const kind: Kind = k;
  const sp = await searchParams;
  const isNew = id === 'new';
  if (isNew) await requireAdmin('catalog.write');
  let data: Awaited<ReturnType<typeof getProduct>> | null = null;
  if (!isNew) { try { data = await getProduct(db(), ctx, kind, id); } catch (e) { if (e instanceof ApiError && e.status === 404) notFound(); throw e; } }
  const p = data?.row as (Record<string, unknown> & { id: string }) | undefined;
  const v = <T,>(key: string, d: T): T => (p && p[key] != null ? (p[key] as T) : d);
  const write = can(ctx.role, 'catalog.write');
  const orn = kind === 'saree' && !isNew ? await db().select({ id: ornaments.id, name: ornaments.name, slot: ornaments.slot, images: ornaments.images, shots: ornaments.shots, mrpPaise: ornaments.mrpPaise, discountPercent: ornaments.discountPercent, discountStartsAt: ornaments.discountStartsAt, discountEndsAt: ornaments.discountEndsAt }).from(ornaments).where(eq(ornaments.status, 'active')).orderBy(asc(ornaments.slot), asc(ornaments.id)) : [];
  const worlds = shopPagesOf(v<string[]>('worlds', []));
  const tags = v<string[]>('tags', []);
  const festivals = festivalsOf(tags);
  const allGens = kind === 'saree' && p ? await listGenerations(db(), ctx, [p.id]) : [];
  // View photos show under "Made with AI"; look photos show inside their style suggestion box.
  const gens = allGens.flatMap((g) => (isLookTarget(g.view) ? [] : [{ ...g, view: g.view as ViewKey }]));
  const lookGens = allGens.flatMap((g) => (isLookTarget(g.view) ? [{ id: g.id, look: g.view.slice(5), status: g.status, url: g.resultUrl ?? undefined, error: g.error ?? undefined }] : []));
  const styling = kind === 'saree' && p ? (await getStylingLooks(db()))[p.id] : undefined;
  const shotGens = kind === 'ornament' && p ? await listShotGenerations(db(), ctx, p.id) : [];
  const shotPending = shotGens.filter((g) => g.status === 'queued' || g.status === 'in_progress').length;
  const orSlot = (kind === 'ornament' ? v('slot', 'necklace') : 'necklace') as (typeof SLOTS)[number];
  const genPending = allGens.filter((g) => g.status === 'queued' || g.status === 'in_progress').length;

  return (
    <>
      <PhotoZoom />
      <Head title={isNew ? `New ${kind === 'ornament' ? 'accessory' : kind}` : `${p?.id} · ${String(v('name', ''))}`} sub={p ? `Updated ${when(p.updatedAt as Date)}` : undefined}>
        <Link className="btn ghost" href={`/admin/catalog?kind=${kind}`}>Back to list</Link>
        {p && write ? (['active', 'draft', 'archived'] as const).filter((s) => s !== p.status).map((s) => (
          <form key={s} action={productStatusAction}><input type="hidden" name="kind" value={kind} /><input type="hidden" name="id" value={p.id} /><input type="hidden" name="status" value={s} /><input type="hidden" name="back" value={`/admin/catalog/${kind}/${p.id}`} />
            <button className="btn ghost sm" type="submit">{s === 'active' ? 'Publish' : s === 'draft' ? 'Move to draft' : 'Archive'}</button></form>)) : null}
        {p && can(ctx.role, 'catalog.delete') ? <DeleteOne action={deleteProductsAction} kind={kind} item={{ id: p.id, name: String(v('name', '')) }} back={`/admin/catalog/${kind}/${p.id}`} done={`/admin/catalog?kind=${kind}&status=${String(p.status)}`} /> : null}
      </Head>
      <Flash ok={one(sp.ok)} err={one(sp.err)} />
      {p ? <p><Badge v={String(p.status)} /></p> : null}

      {/* Keyed by the last update so the form shows fresh values after a photo or view change on this page. */}
      <ProductWizard
        key={p ? new Date(p.updatedAt as Date).getTime() : 'new'}
        action={saveProductAction}
        hidden={{ kind, id: isNew ? '' : id }}
        draftKey={isNew ? `sd-admin-draft-${kind}` : null}
        clearDraftKey={isNew ? undefined : `sd-admin-draft-${kind}`}
        canWrite={write}
        submitLabel={isNew ? `Create ${kind === 'ornament' ? 'accessory' : kind}` : 'Save changes'}
        summary={[
          { label: 'Name', name: 'name' }, { label: 'Photos', name: 'images', fmt: 'lines' }, { label: 'MRP', name: 'mrp', fmt: 'rupees' },
          { label: 'Discount', name: 'discountPercent', fmt: 'percent' },
          ...(isNew ? [{ label: 'Opening stock', name: 'stock' }] : []),
          ...(kind === 'saree'
            ? [{ label: 'Colour', name: 'colour' }, { label: 'Fabric', name: 'fabric' }, { label: 'Blouse', name: 'blouseType' }, { label: 'Shown in', name: 'worlds', fmt: 'multi' as const }]
            : [{ label: 'Type', name: 'slot' }, { label: 'Material', name: 'material' }]),
          { label: 'Visibility', name: 'status' },
        ]}
        steps={[
          { id: 'basics', title: 'Photos and name', hint: kind === 'saree' ? 'What is this saree called, and how would you describe it?' : 'What is this piece called, and how would you describe it?', node: (<>
            <Field name="name" label="Name"><input id="name" name="name" defaultValue={v('name', '')} required minLength={2} maxLength={120} /></Field>
            <Field name="description" label="Description"><textarea id="description" name="description" defaultValue={v('description', '')} maxLength={2000} /></Field>
            <Field name="highlights" label="Highlights" hint="one per line, up to 8"><textarea id="highlights" name="highlights" defaultValue={v<string[]>('highlights', []).join('\n')} /></Field>
            <Field name="images" label="Photo links" hint="one per line: a /path or https:// link. First is the main photo"><textarea id="images" name="images" defaultValue={v<string[]>('images', []).join('\n')} /></Field>
            {isNew && kind === 'ornament' ? (<div className="field">
              <label>Photos <span className="hint">three per piece: the product, then two more. You can make the last two with AI after you save</span></label>
              <div className="bk-views">
                <ShotPicker name="shot_product" label="Product photo" hint="Your own photo of the piece" />
                <ShotPicker name="shot_worn" label="Worn photo (optional)" hint="On a hand, ear, neck… Upload one, or make it with AI after saving" />
                <ShotPicker name="shot_close" label="Close-up (optional)" hint="Upload one, or make it with AI after saving" />
              </div></div>) : null}
            <div className="sub">{isNew ? (kind === 'ornament' ? 'After you save, the next page lets you make the worn and close-up photos with AI.' : 'To upload photo files from your phone or computer, create the item first. The next page has the upload buttons.') : 'Upload photo files in the sections below the form.'}</div>
          </>) },
          { id: 'price', title: 'Price and discount', hint: 'The full price, and an offer if you want one. Dates are optional.', node: (
            <div className="row">
              <Field name="mrp" label="MRP (₹)"><input id="mrp" name="mrp" type="number" min="1" step="1" required defaultValue={p ? Number(p.mrpPaise) / 100 : ''} /></Field>
              <Field name="discountPercent" label="Discount %"><input id="discountPercent" name="discountPercent" type="number" min="0" max="90" defaultValue={v('discountPercent', 0)} /></Field>
              <Field name="discountStartsAt" label="Discount starts" hint="optional, IST"><input id="discountStartsAt" name="discountStartsAt" type="datetime-local" defaultValue={toLocalInput(v<Date | null>('discountStartsAt', null))} /></Field>
              <Field name="discountEndsAt" label="Discount ends" hint="optional, IST"><input id="discountEndsAt" name="discountEndsAt" type="datetime-local" defaultValue={toLocalInput(v<Date | null>('discountEndsAt', null))} /></Field>
            </div>) },
          { id: 'stock', title: 'Stock', hint: isNew ? 'How many pieces do you have, and when should we warn you?' : 'Change the stock count in the Stock section below the form.', node: (
            <div className="row">
              {isNew ? <Field name="stock" label="Opening stock"><input id="stock" name="stock" type="number" min="0" defaultValue={0} /></Field> : null}
              <Field name="lowStockThreshold" label="Warn me at or below"><input id="lowStockThreshold" name="lowStockThreshold" type="number" min="0" defaultValue={v('lowStockThreshold', 5)} /></Field>
              <Field name="position" label="Sort position" hint="lower shows first"><input id="position" name="position" type="number" min="0" defaultValue={v('position', 0)} /></Field>
            </div>) },
          { id: 'details', title: 'Details', hint: kind === 'saree' ? 'Helps customers find it. Fill what you know.' : 'What kind of piece is it?', node: kind === 'saree' ? (<>
            <div className="row">
              <Field name="colour" label="Colour"><input id="colour" name="colour" defaultValue={v('colour', '')} maxLength={60} /></Field>
              <Field name="fabric" label="Fabric"><input id="fabric" name="fabric" defaultValue={v('fabric', '')} maxLength={80} /></Field>
              <Field name="blouseType" label="Blouse"><select id="blouseType" name="blouseType" defaultValue={v('blouseType', 'unstitched')}><option value="unstitched">Unstitched piece</option><option value="stitched">Stitched</option><option value="none">No blouse</option></select></Field>
            </div>
            <div className="field"><label>Shown in</label><div className="actions">{SHOP_PAGES.map((w) => <label key={w} style={{ fontWeight: 400 }}><input type="checkbox" name="worlds" value={w} defaultChecked={worlds.includes(w)} /> {label(w)}</label>)}</div></div>
            <div className="field"><label>Festival <span className="hint">shoppers who tap this festival on the Festive page see the saree; ticking one also puts it on Festive</span></label><div className="actions">{FESTIVALS.map((x) => <label key={x} style={{ fontWeight: 400 }}><input type="checkbox" name="festivals" value={x} defaultChecked={festivals.includes(x)} /> {x}</label>)}</div></div>
            <Field name="tags" label="Other tags" hint="comma separated search words, e.g. Peacock, Temple border"><input id="tags" name="tags" defaultValue={otherTags(tags).join(', ')} /></Field>
          </>) : (
            <div className="row">
              <Field name="slot" label="Type"><select id="slot" name="slot" defaultValue={v('slot', 'necklace')}>{SLOTS.map((s) => <option key={s} value={s}>{label(s)}</option>)}</select></Field>
              <Field name="material" label="Material"><input id="material" name="material" defaultValue={v('material', 'Fashion jewellery')} maxLength={80} /></Field>
            </div>) },
          { id: 'review', title: isNew ? 'Review and create' : 'Review and save', hint: 'Check the summary, then choose who can see it.', node: (
            <Field name="status" label="Visibility"><select id="status" name="status" defaultValue={v('status', 'draft')}><option value="draft">Draft (hidden)</option><option value="active">Live</option><option value="archived">Archived</option></select></Field>) },
        ]}
      />

      {kind === 'saree' && p && write ? (() => {
        const views = (p.views ?? {}) as Partial<Record<ViewKey, string>>;
        const images = (p.images ?? []) as string[];
        const extras = images.filter((u) => !Object.values(views).includes(u));
        const mainShown = fullViewOf({ views, images });
        const back = `/admin/catalog/saree/${p.id}`;
        return (
          <div className="card">
            <div className="head" style={{ marginBottom: 12 }}>
              <h2 style={{ margin: 0 }}>Styling Room views <span className="hint">the photos behind Full view, Close-up, Back, Pallu and The weave</span></h2>
              <form action={autofillAction}><input type="hidden" name="id" value={p.id} /><input type="hidden" name="back" value={back} />
                <button className="btn ghost sm" type="submit" disabled={!images.length}>Fill empty details with AI</button></form>
            </div>
            <div className="bk-views">{VIEW_KEYS.map((k) => (
              <div key={k} className="bk-view">
                <strong>{VIEW_LABELS[k]}</strong>
                <SlotUpload id={p.id} view={k} label={VIEW_LABELS[k]} savedUrl={views[k]} fallbackUrl={k === 'model' ? mainShown ?? undefined : undefined} making={gens.some((g) => g.view === k && (g.status === 'queued' || g.status === 'in_progress'))} action={slotUploadAction} />
                {k === 'model' && mainShown ? (
                  <GenerateViews ids={[p.id]} pending={0} only={['model']} redo label="Improve with AI" />) : null}
                {views[k] ? (
                  <form action={slotSetAction}><input type="hidden" name="id" value={p.id} /><input type="hidden" name="url" value={views[k]} /><input type="hidden" name="view" value="" /><input type="hidden" name="back" value={back} />
                    <button className="btn ghost sm" type="submit">Make it an extra photo</button></form>) : null}
              </div>))}
            </div>
            <div style={{ marginTop: 16 }}><GenerateViews ids={[p.id]} pending={genPending} pollFor={p.id} /></div>
            {gens.length ? (<>
              <h2 style={{ marginTop: 20 }}>Made with AI <span className="hint">check each photo matches the real saree before approving</span></h2>
              <div className="bk-views">{gens.map((g) => (
                <div key={g.id} className="bk-view">
                  <strong>{VIEW_LABELS[g.view]}</strong>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <div className={g.resultUrl || g.status === 'failed' ? 'ph' : 'ph making'}>{g.resultUrl ? <img src={g.resultUrl} alt={`AI ${VIEW_LABELS[g.view]}`} /> : g.status === 'failed' ? 'Failed' : 'Being made…'}</div>
                  <div className="sub">{g.costUsd ? `$${Number(g.costUsd).toFixed(3)} · ` : ''}{g.status === 'ready' ? 'Waiting for you' : g.status === 'failed' ? (g.error ?? 'Failed') : 'Running'}</div>
                  {g.status === 'ready' || g.status === 'failed' ? (
                    <form action={generationDecisionAction} className="actions"><input type="hidden" name="gen" value={g.id} /><input type="hidden" name="back" value={back} />
                      {g.status === 'ready' ? <button className="btn sm" type="submit" name="decision" value="approve">Approve</button> : null}
                      <button className="btn ghost sm" type="submit" name="decision" value="reject">Dismiss</button></form>) : null}
                </div>))}
              </div>
              <div className="sub" style={{ marginTop: 8 }}>Dismiss a photo, then generate again to try another one.</div></>) : null}
            {extras.length ? (<>
              <h2 style={{ marginTop: 20 }}>Extra photos</h2>
              <div className="bk-views">{extras.map((u) => (
                <div key={u} className="bk-view">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <div className="ph"><img src={u} alt="" /></div>
                  <form action={slotSetAction} className="actions"><input type="hidden" name="id" value={p.id} /><input type="hidden" name="url" value={u} /><input type="hidden" name="back" value={back} />
                    <select name="view" aria-label="Use this photo as" defaultValue=""><option value="" disabled>Use as…</option>{VIEW_KEYS.map((k) => <option key={k} value={k}>{VIEW_LABELS[k]}</option>)}<option value="remove">Remove photo</option></select>
                    <button className="btn ghost sm" type="submit">Apply</button></form>
                </div>))}
              </div></>) : null}
            <div className="sub" style={{ marginTop: 10 }}>JPG, PNG or WebP up to 5 MB. Replacing a view removes the old photo. Approving an AI photo puts it in its view and replaces what was there. Improve with AI remakes the Full view at the same quality as the AI views; approving it keeps your original as an extra photo.</div>
          </div>);
      })() : null}

      {kind === 'saree' && p && write ? (() => {
        const now = new Date();
        const pickable = orn.map((o) => ({ id: o.id, name: o.name, slot: o.slot, rupees: Math.round(effectivePrice(o, now) / 100), img: ornamentPhoto(o, { small: true }) }));
        const boxes = LOOKS.map((l) => ({ ...l, photo: styling?.[l.key]?.photo, ornaments: styling?.[l.key]?.ornaments ?? [] }));
        return (
          <div className="card">
            <div className="head" style={{ marginBottom: 12 }}>
              <h2 style={{ margin: 0 }}>Style suggestions <span className="hint">the three looks shown in the Styling Room: a photo and the accessories for each</span></h2>
            </div>
            <LookSlots sareeId={p.id} looks={boxes} ornaments={pickable} defaultIds={data!.looks} gens={lookGens} />
            <div className="sub" style={{ marginTop: 10 }}>Upload the photo yourself (JPG, PNG or WebP up to 5 MB), or pick the accessories and make the photo with AI: it sends the saree photo and each accessory&apos;s photo, and charges the wallet like a saree view. A look left empty keeps the Styling Room’s own photo and pairing. Preview mode: looks are kept in this browser only until the database is connected.</div>
          </div>);
      })() : null}

      {p && write && kind === 'ornament' ? (() => {
        const shots = (p.shots ?? {}) as Partial<Record<(typeof SHOT_KEYS)[number], string>>;
        const images = (p.images ?? []) as string[];
        const extras = images.filter((u) => !Object.values(shots).includes(u));
        const labels = Object.fromEntries(SHOT_KEYS.map((k) => [k, shotLabel(orSlot, k)])) as Record<(typeof SHOT_KEYS)[number], string>;
        return (
          <div className="card">
            <div className="head" style={{ marginBottom: 12 }}>
              <h2 style={{ margin: 0 }}>Photos <span className="hint">three per piece: the product, {labels.worn.toLowerCase()} and a close-up</span></h2>
            </div>
            <div className="bk-views">{SHOT_KEYS.map((k) => (
              <div key={k} className="bk-view">
                <strong>{labels[k]}</strong>
                <SlotUpload id={p.id} view={k} label={labels[k]} savedUrl={shots[k]} fallbackUrl={k === 'product' ? extras[0] : undefined} making={shotGens.some((g) => g.shot === k && (g.status === 'queued' || g.status === 'in_progress'))} action={shotUploadAction} />
              </div>))}
            </div>
            <div style={{ marginTop: 16 }}><GenerateShots id={p.id} pending={shotPending} labels={labels} /></div>
            {shotGens.length ? (<>
              <h2 style={{ marginTop: 20 }}>Made with AI <span className="hint">check each photo matches the real piece before approving</span></h2>
              <div className="bk-views">{shotGens.map((g) => (
                <div key={g.id} className="bk-view">
                  <strong>{labels[g.shot]}</strong>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <div className={g.resultUrl || g.status === 'failed' ? 'ph' : 'ph making'}>{g.resultUrl ? <img src={g.resultUrl} alt={`AI ${labels[g.shot]}`} /> : g.status === 'failed' ? 'Failed' : 'Being made…'}</div>
                  <div className="sub">{g.costUsd ? `$${Number(g.costUsd).toFixed(3)} · ` : ''}{g.status === 'ready' ? 'Waiting for you' : g.status === 'failed' ? (g.error ?? 'Failed') : 'Running'}</div>
                  {g.status === 'ready' || g.status === 'failed' ? (
                    <form action={shotDecisionAction} className="actions"><input type="hidden" name="gen" value={g.id} /><input type="hidden" name="id" value={p.id} />
                      {g.status === 'ready' ? <button className="btn sm" type="submit" name="decision" value="approve">Approve</button> : null}
                      <button className="btn ghost sm" type="submit" name="decision" value="reject">Dismiss</button></form>) : null}
                </div>))}
              </div>
              <div className="sub" style={{ marginTop: 8 }}>Dismiss a photo, then generate again to try another one.</div></>) : null}
            {extras.length ? (<>
              <h2 style={{ marginTop: 20 }}>Other photos</h2>
              <div className="bk-views">{extras.map((u) => (
                <div key={u} className="bk-view">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <div className="ph"><img src={u} alt="" /></div>
                </div>))}
              </div>
              <div className="sub">To remove one, delete its link from the Photo links box above and save.</div></>) : null}
            <div className="sub" style={{ marginTop: 10 }}>JPG, PNG or WebP up to 5 MB. Uploading into a slot replaces its photo. Approving an AI photo replaces what was in that slot.</div>
          </div>);
      })() : null}

      {p && can(ctx.role, 'stock.adjust') ? (
        <div className="grid g2">
          <div className="card"><h2>Stock: {Number(p.stock)} in hand</h2>
            <form action={stockAction}><input type="hidden" name="kind" value={kind} /><input type="hidden" name="id" value={p.id} />
              <div className="row"><Field name="mode" label="Change"><select id="mode" name="mode"><option value="add">Add or remove (use a minus to remove)</option><option value="set">Set to a counted number</option></select></Field>
                <Field name="amount" label="Number"><input id="amount" name="amount" type="number" step="1" required /></Field></div>
              <Field name="reason" label="Why" hint="required, kept in the history"><input id="reason" name="reason" required maxLength={200} placeholder="New batch received" /></Field>
              <button className="btn sm" type="submit">Update stock</button></form></div>
          <div className="card tablewrap"><h2>Stock history</h2>
            {data!.moves.length === 0 ? <div className="mute">No movements yet.</div> : <table><tbody>{data!.moves.map((m) => <tr key={m.id}><td>{when(m.createdAt)}</td><td>{label(m.reason)}{m.note ? <div className="sub">{m.note}</div> : null}</td><td className={`r ${m.delta < 0 ? 'bad' : ''}`}>{m.delta > 0 ? `+${m.delta}` : m.delta}</td></tr>)}</tbody></table>}</div>
        </div>) : null}

      {kind === 'saree' && p && write ? (
        <form action={defaultLookAction} className="card"><input type="hidden" name="id" value={p.id} />
          <h2>Default look <span className="hint">the accessories shown with this saree at first</span></h2>
          {SLOTS.map((slot) => { const opts = orn.filter((o) => o.slot === slot); if (!opts.length) return null; return (
            <div key={slot} className="field"><label style={{ textTransform: 'capitalize' }}>{slot}</label><div className="actions">{opts.map((o) => <label key={o.id} style={{ fontWeight: 400 }}><input type="checkbox" name="ornaments" value={o.id} defaultChecked={data!.looks.includes(o.id)} /> {o.name}</label>)}</div></div>); })}
          <button className="btn sm" type="submit">Save default look</button>
        </form>) : null}
    </>
  );
}

import Link from 'next/link';
import { db } from '@/db/client';
import { requireAdmin } from '@/admin/session';
import { can } from '@/lib/rbac';
import { inr, label } from '@/admin/format';
import { countProductsByStatus, listProducts, PRODUCT_STATUSES, type Kind, type ProductStatus } from '@/services/admin-catalog';
import { Flash, Head, one, type SP } from '../../ui';
import { ProductThumb } from './product-thumb';
import { SelectToDelete } from './delete-products';
import { deleteProductsAction } from '../../actions';

export const dynamic = 'force-dynamic';

const STATUS_LABEL: Record<ProductStatus, string> = { active: 'Active', draft: 'Draft', archived: 'Archived' };
const EMPTY_NOTE: Record<ProductStatus, string> = {
  active: 'Nothing is live in the shop yet. Publish a draft to show it here.',
  draft: 'No drafts. New and bulk-uploaded items wait here until you publish them.',
  archived: 'Nothing archived. Items you take off the shop for good land here.',
};

type Row = Awaited<ReturnType<typeof listProducts>>[number];

/** Only real uploads count. The seed data holds placeholder paths like /images/sarees/SA00001.png that don't exist (same rule as the shop's catalog.js). */
const upload = (u: string | undefined) => (u && /^https:\/\//.test(u) ? u : undefined);

/**
 * The photo the owner recognises first: the full view for a saree, the product shot for an accessory, else the first upload.
 * Without an upload, the photo bundled with the shop (img/<id>.jpg), as the storefront does; ProductThumb shows "No photo" if that is missing too.
 */
function thumbOf(p: Row): string {
  const first = 'views' in p ? upload(p.views.model) : 'shots' in p ? upload(p.shots.product) : undefined;
  return first ?? p.images.map(upload).find(Boolean) ?? ('slot' in p ? `/img/orn/${p.id}-s.jpg` : `/img/${p.id}.jpg`);
}

const salePaise = (p: Row) => Math.round(p.mrpPaise * (100 - (p.discountPercent ?? 0)) / 100);

function stockText(p: Row) {
  if (p.stock <= 0) return { text: 'Out of stock', cls: 'bad' };
  if (p.stock <= p.lowStockThreshold) return { text: `Only ${p.stock} left`, cls: 'warn' };
  return { text: `${p.stock} in stock`, cls: '' };
}

export default async function Catalogue({ searchParams }: { searchParams: SP }) {
  const ctx = await requireAdmin('catalog.read');
  const sp = await searchParams;
  const kind: Kind = one(sp.kind) === 'ornament' ? 'ornament' : 'saree';
  const statusParam = one(sp.status);
  const status: ProductStatus = (PRODUCT_STATUSES as readonly string[]).includes(statusParam) ? (statusParam as ProductStatus) : 'active';
  const q = one(sp.q); const lowStock = one(sp.low) === '1';
  const [rows, counts] = await Promise.all([
    listProducts(db(), ctx, kind, { q, status, lowStock }),
    countProductsByStatus(db(), ctx, kind, { q, lowStock }),
  ]);
  const noun = kind === 'saree' ? 'sarees' : 'accessories';
  const total = counts.active + counts.draft + counts.archived;
  const href = (over: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    const all = { kind, status, q, low: lowStock ? '1' : '', ...over };
    for (const [k, v] of Object.entries(all)) if (v) p.set(k, v);
    return `/admin/catalog?${p.toString()}`;
  };
  const filtered = Boolean(q.trim()) || lowStock;
  const canDelete = can(ctx.role, 'catalog.delete');
  const list = (
    <ul className={`pl-list${canDelete ? ' pick' : ''}`}>
      <li className="pl-head" aria-hidden="true">{canDelete ? <span className="pl-pick" /> : null}<span /><span>{kind === 'saree' ? 'Saree' : 'Accessory'}</span><span className="r">Price</span><span className="r">Stock</span></li>
      {rows.map((p) => {
        const img = thumbOf(p);
        const st = stockText(p);
        const off = p.discountPercent ?? 0;
        return (
          <li key={p.id}>
            {canDelete ? <label className="pl-pick"><input type="checkbox" name="id" value={p.id} data-name={p.name} /><span className="sr">Select {p.name || p.id}</span></label> : null}
            <Link href={`/admin/catalog/${kind}/${p.id}`} className={`pl-row s-${p.status}`}>
              <span className="pl-thumb"><ProductThumb key={img} src={img} /></span>
              <span className="pl-name">
                <b>{p.name || 'Untitled'}</b>
                <span className="sub">{p.id}{'slot' in p ? ` · ${label(p.slot)}` : ''}</span>
              </span>
              <span className="pl-price r">
                <b>{inr(salePaise(p))}</b>
                {off ? <span className="sub"><s>{inr(p.mrpPaise)}</s> {off}% off</span> : null}
              </span>
              <span className={`pl-stock r ${st.cls}`}>{st.text}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );

  return (
    <>
      <Head title="Catalogue" sub={`${total} ${noun}${filtered ? ' match' : ''} · ${counts.active} live in the shop`}>
        {can(ctx.role, 'catalog.write') && kind === 'saree' ? <Link className="btn" href="/admin/catalog/intake">Bulk upload sarees</Link> : null}
        {can(ctx.role, 'catalog.write') ? <Link className={`btn${kind === 'saree' ? ' ghost' : ''}`} href={`/admin/catalog/${kind}/new`}>Add {kind === 'saree' ? 'saree' : 'accessory'}</Link> : null}
      </Head>
      <Flash ok={one(sp.ok)} err={one(sp.err)} />
      <div className="tabs"><Link href="/admin/catalog?kind=saree" className={kind === 'saree' ? 'on' : ''}>Sarees</Link><Link href="/admin/catalog?kind=ornament" className={kind === 'ornament' ? 'on' : ''}>Accessories</Link></div>

      <div className="card pl">
        <div className="pl-bar">
          <nav className="pl-status" aria-label="Status">
            {PRODUCT_STATUSES.map((s) => (
              <Link key={s} href={href({ status: s })} className={`pl-st s-${s}${s === status ? ' on' : ''}`} aria-current={s === status ? 'page' : undefined}>
                {STATUS_LABEL[s]}<span className="n">{counts[s]}</span>
              </Link>
            ))}
          </nav>
          <form className="pl-search" method="get" role="search">
            <input type="hidden" name="kind" value={kind} /><input type="hidden" name="status" value={status} />
            {lowStock ? <input type="hidden" name="low" value="1" /> : null}
            <label htmlFor="q" className="sr">Search {noun}</label>
            <input id="q" name="q" type="search" defaultValue={q} maxLength={60} placeholder="Search by name or code" />
            <button className="btn ghost sm" type="submit">Search</button>
          </form>
          <Link href={href({ low: lowStock ? '' : '1' })} className={`pl-chip${lowStock ? ' on' : ''}`} aria-pressed={lowStock}>Low stock only</Link>
        </div>

        {rows.length === 0 ? (
          <div className="empty">
            {filtered ? <>No {STATUS_LABEL[status].toLowerCase()} {noun} match this search. <Link href={href({ q: '', low: '' })}>Clear search</Link></> : EMPTY_NOTE[status]}
          </div>
        ) : canDelete ? (
          <SelectToDelete action={deleteProductsAction} kind={kind} back={href({})} done={href({})}>{list}</SelectToDelete>
        ) : list}
      </div>
    </>
  );
}

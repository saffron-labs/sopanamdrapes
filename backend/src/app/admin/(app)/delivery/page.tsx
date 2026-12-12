import { db } from '@/db/client';
import { requireAdmin } from '@/admin/session';
import { listPartners } from '@/services/delivery';
import { saveDeliveryPartnersAction } from '../../actions';
import { Flash, Head, one, type SP } from '../../ui';

export const dynamic = 'force-dynamic';

export default async function DeliveryPage({ searchParams }: { searchParams: SP }) {
  const ctx = await requireAdmin('settings.write');
  const sp = await searchParams;
  const partners = await listPartners(db(), ctx);
  return (
    <>
      <Head title="Delivery partners" sub="Choose which couriers you ship with. They appear in the Mark shipped form on every order." />
      <Flash ok={one(sp.ok)} err={one(sp.err)} />
      <form action={saveDeliveryPartnersAction}>
        {partners.map((p) => (
          <div className="card" key={p.id}>
            <h2>{p.name}</h2>
            <p className="sub">{p.blurb}</p>
            {p.id === 'other' ? null : p.connected
              ? <p>Account connected.</p>
              : <p className="sub"><b>Not connected yet.</b> To book pickups and create tracking numbers automatically, the account keys ({p.missing.join(', ')}) need to be added on the server. Until then, book on the courier's own site and type the tracking number into the order.</p>}
            <label style={{ fontWeight: 400 }}><input type="checkbox" name="enabled" value={p.id} defaultChecked={p.enabled} /> Use {p.name}</label>
            <br />
            <label style={{ fontWeight: 400 }}><input type="radio" name="defaultCourier" value={p.id} defaultChecked={p.isDefault} /> Pick {p.name} first when marking an order shipped</label>
          </div>
        ))}
        <button className="btn" type="submit">Save</button>
      </form>
    </>
  );
}

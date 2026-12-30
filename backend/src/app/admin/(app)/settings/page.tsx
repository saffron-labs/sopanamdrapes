import { db } from '@/db/client';
import { requireAdmin } from '@/admin/session';
import { badSettings, getSettings, shownSettings } from '@/lib/settings';
import { saveSettingsAction } from '../../actions';
import { Field, Flash, Head, one, type SP } from '../../ui';

export const dynamic = 'force-dynamic';

export default async function SettingsPage({ searchParams }: { searchParams: SP }) {
  await requireAdmin('settings.write');
  const sp = await searchParams;
  const s = await getSettings(db(), { fresh: true });
  const bad = await badSettings(db());
  const r = (p: number) => p / 100;
  return (
    <>
      <Head title="Settings" sub="Business rules. Changes apply to the storefront within seconds and are recorded in the activity log." />
      <Flash ok={one(sp.ok)} err={one(sp.err)} />
      {bad.length > 0 && <Flash err={`The store can't use ${bad.length === 1 ? 'one stored value' : `${bad.length} stored values`} and shows the built-in one instead: ${bad.map((b) => b.why).join('. ')}. Check the boxes below and press Save settings to replace ${bad.length === 1 ? 'it' : 'them'}`} />}
      <form action={saveSettingsAction}>
        <input type="hidden" name="shown" value={shownSettings(s)} />
        <div className="card"><h2>Orders</h2>
          <label style={{ fontWeight: 400 }}><input type="checkbox" name="checkoutOpen" defaultChecked={s.checkoutOpen} /> Accept new orders <span className="hint">(untick to pause checkout without taking the site down)</span></label>
          <div className="row" style={{ marginTop: 12 }}>
            <Field name="maxQtyPerLook" label="Max quantity per look"><input id="maxQtyPerLook" name="maxQtyPerLook" type="number" min="1" max="10" defaultValue={s.maxQtyPerLook} /></Field>
            <Field name="reservationMinutes" label="Hold stock for unpaid orders (minutes)"><input id="reservationMinutes" name="reservationMinutes" type="number" min="5" max="120" defaultValue={s.reservationMinutes} /></Field>
            <Field name="returnWindowDays" label="Return window (days)"><input id="returnWindowDays" name="returnWindowDays" type="number" min="0" max="60" defaultValue={s.returnWindowDays} /></Field></div></div>
        <div className="card"><h2>Accessory bundle offer</h2>
          <div className="row"><Field name="bundlePercent" label="Discount on accessories (%)"><input id="bundlePercent" name="bundlePercent" type="number" min="0" max="50" defaultValue={s.bundlePercent} /></Field>
            <Field name="bundleMinPieces" label="Applies from this many accessories in a look"><input id="bundleMinPieces" name="bundleMinPieces" type="number" min="1" max="7" defaultValue={s.bundleMinPieces} /></Field></div></div>
        <div className="card"><h2>Shipping and Cash on Delivery</h2>
          <div className="row"><Field name="shippingFlat" label="Shipping charge (₹)"><input id="shippingFlat" name="shippingFlat" type="number" min="0" step="1" defaultValue={r(s.shippingFlatPaise)} /></Field>
            <Field name="freeShippingOver" label="Free shipping over (₹)" hint="0 = never"><input id="freeShippingOver" name="freeShippingOver" type="number" min="0" step="1" defaultValue={r(s.freeShippingOverPaise)} /></Field></div>
          <label style={{ fontWeight: 400 }}><input type="checkbox" name="codEnabled" defaultChecked={s.codEnabled} /> Allow Cash on Delivery</label>
          <div className="row" style={{ marginTop: 12 }}><Field name="codLimit" label="Largest COD order (₹)"><input id="codLimit" name="codLimit" type="number" min="0" step="1" defaultValue={r(s.codLimitPaise)} /></Field>
            <Field name="codFee" label="COD fee (₹)"><input id="codFee" name="codFee" type="number" min="0" step="1" defaultValue={r(s.codFeePaise)} /></Field></div></div>
        <div className="card"><h2>Delivery estimate</h2>
          <p className="sub">Product pages and checkout show &quot;Delivery by&quot; a date worked out from these numbers and the customer&apos;s pincode. Sundays are skipped. Keep them in line with the Shipping policy on <a href="/admin/content">Site content</a>.</p>
          <div className="row"><Field name="dispatchDays" label="Working days to pack and hand to the courier"><input id="dispatchDays" name="dispatchDays" type="number" min="0" max="15" defaultValue={s.dispatchDays} /></Field></div>
          <div className="row"><Field name="keralaDaysMin" label="Kerala: fastest (days in transit)"><input id="keralaDaysMin" name="keralaDaysMin" type="number" min="0" max="30" defaultValue={s.keralaDaysMin} /></Field>
            <Field name="keralaDaysMax" label="Kerala: slowest"><input id="keralaDaysMax" name="keralaDaysMax" type="number" min="0" max="30" defaultValue={s.keralaDaysMax} /></Field></div>
          <div className="row"><Field name="indiaDaysMin" label="Rest of India: fastest"><input id="indiaDaysMin" name="indiaDaysMin" type="number" min="0" max="30" defaultValue={s.indiaDaysMin} /></Field>
            <Field name="indiaDaysMax" label="Rest of India: slowest"><input id="indiaDaysMax" name="indiaDaysMax" type="number" min="0" max="30" defaultValue={s.indiaDaysMax} /></Field></div></div>
        <div className="card"><h2>Ratings and reviews</h2>
          <label style={{ fontWeight: 400 }}><input type="checkbox" name="reviewsOpen" defaultChecked={s.reviewsOpen} /> Let customers rate what they bought, after delivery <span className="hint">(every review waits for approval on <a href="/admin/reviews">Reviews</a>)</span></label></div>
        <div className="card"><h2>Storefront</h2>
          <div className="row"><Field name="supportEmail" label="Support email"><input id="supportEmail" name="supportEmail" type="email" required maxLength={200} defaultValue={s.supportEmail} /></Field>
            <Field name="supportPhone" label="Support phone"><input id="supportPhone" name="supportPhone" maxLength={30} defaultValue={s.supportPhone} /></Field></div>
          <p className="sub">The announcement bar, photos, page words and the contact details shown on the site are on <a href="/admin/content">Site content</a>.</p></div>
        <button className="btn" type="submit">Save settings</button>
      </form>
    </>
  );
}

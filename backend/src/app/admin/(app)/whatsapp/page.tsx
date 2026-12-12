import { db } from '@/db/client';
import { requireAdmin } from '@/admin/session';
import { when } from '@/admin/format';
import { WA_STAGES } from '@/db/schema';
import { listStages, recentMessages, STAGE_DEFS, whatsappConfig } from '@/services/whatsapp';
import { saveWhatsappStageAction, sendWhatsappTestAction } from '../../actions';
import { Empty, Flash, Head, one, type SP } from '../../ui';

export const dynamic = 'force-dynamic';

export default async function WhatsappPage({ searchParams }: { searchParams: SP }) {
  const ctx = await requireAdmin('settings.write');
  const sp = await searchParams;
  const cfg = whatsappConfig();
  const [stages, log] = await Promise.all([listStages(db(), ctx), recentMessages(db(), ctx)]);
  return (
    <>
      <Head title="WhatsApp messages" sub="Choose which order updates are sent to customers on WhatsApp. Each one is off until you switch it on." />
      <Flash ok={one(sp.ok)} err={one(sp.err)} />

      <div className="card">
        <h2>Step 1. Connection</h2>
        {cfg.connected ? (
          <p>Connected. Messages go out from WhatsApp number ID <b>{cfg.phoneNumberId}</b>.</p>
        ) : (
          <>
            <p><b>Not connected yet.</b> Nothing is sent until the Meta keys are added, and orders carry on as normal.</p>
            <p className="sub">Once the client's Meta business account is ready, add these on the server: {cfg.missing.join(', ')}. The keys never appear in the admin.</p>
          </>
        )}
      </div>

      <div className="card">
        <h2>Step 2. Messages for each stage</h2>
        <p className="sub">WhatsApp only allows pre-approved templates. Create each one in Meta Business, wait for approval, then paste its exact name here. Variables must be in the order shown.</p>
        {stages.map((s) => {
          const d = STAGE_DEFS[s.stage];
          return (
            <form key={s.stage} action={saveWhatsappStageAction} className="card" style={{ marginTop: 12 }}>
              <input type="hidden" name="stage" value={s.stage} />
              <h3 style={{ margin: 0 }}>{d.label}</h3>
              <div className="sub">{d.when}</div>
              <div className="row" style={{ marginTop: 10 }}>
                <div className="field"><label htmlFor={`t-${s.stage}`}>Approved template name</label><input id={`t-${s.stage}`} name="templateName" maxLength={100} defaultValue={s.templateName} placeholder={`sd_order_${s.stage}`} /></div>
                <div className="field"><label htmlFor={`l-${s.stage}`}>Language</label><input id={`l-${s.stage}`} name="language" maxLength={5} defaultValue={s.language} /></div>
              </div>
              <p className="sub">Suggested wording to submit in Meta ({d.vars.length} variable{d.vars.length === 1 ? '' : 's'}: {d.vars.map((v, i) => `{{${i + 1}}} ${{ name: 'first name', order: 'order number', total: 'total', courier: 'courier', awb: 'tracking number' }[v]}`).join(', ')}):<br /><i>{d.suggested}</i></p>
              <label style={{ fontWeight: 400 }}><input type="checkbox" name="enabled" defaultChecked={s.enabled} /> Send this message to customers</label>
              <div style={{ marginTop: 10 }}><button className="btn" type="submit">Save</button></div>
            </form>
          );
        })}
      </div>

      <div className="card">
        <h2>Step 3. Send yourself a test</h2>
        {cfg.connected ? (
          <form action={sendWhatsappTestAction}>
            <div className="row">
              <div className="field"><label htmlFor="test-stage">Message</label><select id="test-stage" name="stage">{WA_STAGES.map((k) => <option key={k} value={k}>{STAGE_DEFS[k].label}</option>)}</select></div>
              <div className="field"><label htmlFor="test-phone">Your mobile number</label><input id="test-phone" name="phone" inputMode="tel" maxLength={16} required placeholder="9876543210" /></div>
            </div>
            <button className="btn" type="submit">Send test</button>
          </form>
        ) : <p className="sub">Available once WhatsApp is connected.</p>}
      </div>

      <div className="card tablewrap">
        <h2>Recent messages</h2>
        {log.length === 0 ? <Empty>No messages sent yet.</Empty> : (
          <table><thead><tr><th>When</th><th>Order</th><th>Message</th><th>To</th><th>Result</th></tr></thead>
            <tbody>{log.map((m) => (
              <tr key={m.id}><td>{when(m.createdAt)}</td><td>{m.orderNumber}</td>
                <td>{m.stage === 'test' ? 'Test' : STAGE_DEFS[m.stage as keyof typeof STAGE_DEFS]?.label ?? m.stage}</td>
                <td>***{m.toPhone.slice(-4)}</td>
                <td>{m.status === 'sent' ? 'Sent' : <span title={m.error ?? ''}>Failed: {m.error}</span>}</td></tr>))}</tbody></table>)}
      </div>
    </>
  );
}

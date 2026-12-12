import { desc, eq } from 'drizzle-orm';
import type { Db } from '@/db/client';
import { orders, whatsappMessages, whatsappTemplates, WA_STAGES, type WaStage } from '@/db/schema';
import { audit, type AdminCtx } from '@/lib/audit';
import { env } from '@/lib/env';
import { badRequest, notFound } from '@/lib/errors';
import { formatINR } from '@/lib/money';
import { assertCan } from '@/lib/rbac';

type Vars = { name: string; order: string; total: string; courier: string; awb: string };
type StageDef = {
  label: string;
  when: string;
  /** Variables the approved Meta template must contain, in this order: {{1}}, {{2}}, ... */
  vars: readonly (keyof Vars)[];
  /** Suggested wording to copy into Meta's template editor. */
  suggested: string;
};

export const STAGE_DEFS: Record<WaStage, StageDef> = {
  booked: { label: 'Order booked', when: 'The moment an order is placed or paid', vars: ['name', 'order', 'total'], suggested: 'Hi {{1}}, thank you for shopping with Sopanam Drapes! Your order {{2}} for {{3}} is booked. We will update you when it ships.' },
  packed: { label: 'Order packed', when: 'When you mark the order packed', vars: ['name', 'order'], suggested: 'Hi {{1}}, your Sopanam Drapes order {{2}} is packed and getting ready to ship.' },
  shipped: { label: 'Order shipped', when: 'When you mark the order shipped', vars: ['name', 'order', 'courier', 'awb'], suggested: 'Hi {{1}}, your Sopanam Drapes order {{2}} is on its way with {{3}}. Tracking number: {{4}}.' },
  delivered: { label: 'Order delivered', when: 'When you mark the order delivered', vars: ['name', 'order'], suggested: 'Hi {{1}}, your Sopanam Drapes order {{2}} has been delivered. We hope you love it! Reply here if you need anything.' },
  cancelled: { label: 'Order cancelled', when: 'When an order is cancelled', vars: ['name', 'order'], suggested: 'Hi {{1}}, your Sopanam Drapes order {{2}} has been cancelled. Any payment made will be refunded to you.' },
};

/** The connection lives in server settings (env), never in the admin form, so a staff login cannot read the token. */
export function whatsappConfig(): { connected: boolean; missing: string[]; phoneNumberId?: string } {
  const e = env();
  const missing: string[] = [];
  if (!e.WHATSAPP_TOKEN) missing.push('WHATSAPP_TOKEN');
  if (!e.WHATSAPP_PHONE_NUMBER_ID) missing.push('WHATSAPP_PHONE_NUMBER_ID');
  return { connected: missing.length === 0, missing, phoneNumberId: e.WHATSAPP_PHONE_NUMBER_ID };
}

export type StageRow = { stage: WaStage; enabled: boolean; templateName: string; language: string };

export async function listStages(db: Db, ctx: AdminCtx): Promise<StageRow[]> {
  assertCan(ctx.role, 'settings.write');
  const rows = await db.select().from(whatsappTemplates);
  return WA_STAGES.map((stage) => {
    const r = rows.find((x) => x.stage === stage);
    return { stage, enabled: r?.enabled ?? false, templateName: r?.templateName ?? '', language: r?.language ?? 'en' };
  });
}

export async function saveStage(db: Db, ctx: AdminCtx, stage: string, input: { enabled: boolean; templateName: string; language: string }) {
  assertCan(ctx.role, 'settings.write');
  if (!(WA_STAGES as readonly string[]).includes(stage)) throw badRequest('Unknown order stage');
  const templateName = input.templateName.trim();
  const language = input.language.trim() || 'en';
  if (templateName && !/^[a-z0-9_]{1,512}$/.test(templateName)) throw badRequest('Template names use only small letters, numbers and underscores, exactly as in Meta');
  if (!/^[a-z]{2}(_[A-Z]{2})?$/.test(language)) throw badRequest('Language looks like en or en_IN');
  if (input.enabled && !templateName) throw badRequest('Add the approved template name before switching this message on');
  const s = stage as WaStage;
  const [before] = await db.select().from(whatsappTemplates).where(eq(whatsappTemplates.stage, s));
  await db.insert(whatsappTemplates).values({ stage: s, enabled: input.enabled, templateName, language, updatedBy: ctx.email })
    .onConflictDoUpdate({ target: whatsappTemplates.stage, set: { enabled: input.enabled, templateName, language, updatedBy: ctx.email, updatedAt: new Date() } });
  await audit(db, ctx, 'whatsapp.stage', 'whatsapp', s, before ?? null, { enabled: input.enabled, templateName, language });
}

export async function recentMessages(db: Db, ctx: AdminCtx, limit = 30) {
  assertCan(ctx.role, 'settings.write');
  return db.select().from(whatsappMessages).orderBy(desc(whatsappMessages.id)).limit(limit);
}

/** Digits only, with the India country code when a bare 10-digit mobile is stored. */
export function waNumber(phone: string): string {
  const d = phone.replace(/\D/g, '');
  return d.length === 10 ? `91${d}` : d;
}

type Sent = { ok: true; id: string } | { ok: false; error: string };

async function postTemplate(to: string, name: string, language: string, params: string[]): Promise<Sent> {
  const { WHATSAPP_TOKEN: token, WHATSAPP_PHONE_NUMBER_ID: id } = env();
  if (!token || !id) return { ok: false, error: 'WhatsApp is not connected' };
  try {
    const res = await fetch(`https://graph.facebook.com/v21.0/${id}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messaging_product: 'whatsapp', to, type: 'template',
        template: { name, language: { code: language }, components: params.length ? [{ type: 'body', parameters: params.map((text) => ({ type: 'text', text })) }] : [] },
      }),
      signal: AbortSignal.timeout(10_000),
    });
    const body = (await res.json().catch(() => ({}))) as { messages?: { id: string }[]; error?: { message?: string } };
    if (!res.ok) return { ok: false, error: (body.error?.message ?? `WhatsApp answered ${res.status}`).slice(0, 300) };
    return { ok: true, id: body.messages?.[0]?.id ?? '' };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message.slice(0, 300) : 'Could not reach WhatsApp' };
  }
}

const firstName = (full: string) => full.trim().split(/\s+/)[0] || 'there';

function paramsFor(stage: WaStage, v: Vars): string[] {
  return STAGE_DEFS[stage].vars.map((k) => v[k] || '-');
}

/** Best effort and silent when WhatsApp is not connected or the stage is off: a message must never affect an order. */
export async function sendOrderStage(db: Db, orderId: string, stage: WaStage): Promise<void> {
  if (!whatsappConfig().connected) return;
  const [cfg] = await db.select().from(whatsappTemplates).where(eq(whatsappTemplates.stage, stage));
  if (!cfg?.enabled || !cfg.templateName) return;
  const [o] = await db.select().from(orders).where(eq(orders.id, orderId));
  if (!o) return;
  const to = waNumber(o.contactPhone);
  const vars: Vars = { name: firstName(o.address.name), order: o.number, total: formatINR(o.totalPaise), courier: o.trackingCarrier ?? '', awb: o.trackingAwb ?? '' };
  const r = await postTemplate(to, cfg.templateName, cfg.language, paramsFor(stage, vars));
  await db.insert(whatsappMessages).values({ orderId: o.id, orderNumber: o.number, stage, toPhone: to, status: r.ok ? 'sent' : 'failed', waMessageId: r.ok ? r.id : null, error: r.ok ? null : r.error });
}

/** "Send a test to my number": uses the stage's real template with sample values. */
export async function sendTest(db: Db, ctx: AdminCtx, stage: string, phone: string): Promise<string> {
  assertCan(ctx.role, 'settings.write');
  if (!(WA_STAGES as readonly string[]).includes(stage)) throw notFound('Unknown order stage');
  const s = stage as WaStage;
  if (!whatsappConfig().connected) throw badRequest('WhatsApp is not connected yet. Add the Meta keys first');
  const to = waNumber(phone);
  if (!/^\d{11,15}$/.test(to)) throw badRequest('Enter a mobile number, for example 9876543210');
  const [cfg] = await db.select().from(whatsappTemplates).where(eq(whatsappTemplates.stage, s));
  if (!cfg?.templateName) throw badRequest('Add the approved template name for this message first');
  const sample: Vars = { name: 'Test', order: 'SD-TEST-0001', total: '₹4,999', courier: 'Shiprocket', awb: 'TEST123456' };
  const r = await postTemplate(to, cfg.templateName, cfg.language, paramsFor(s, sample));
  await db.insert(whatsappMessages).values({ orderNumber: 'Test', stage: 'test', toPhone: to, status: r.ok ? 'sent' : 'failed', waMessageId: r.ok ? r.id : null, error: r.ok ? null : r.error });
  await audit(db, ctx, 'whatsapp.test', 'whatsapp', s, null, { to: `***${to.slice(-4)}`, ok: r.ok });
  if (!r.ok) throw badRequest(`Test not sent: ${r.error}`);
  return `Test sent to ***${to.slice(-4)}. Check WhatsApp on that phone`;
}

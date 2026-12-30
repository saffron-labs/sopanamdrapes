// AI photo wallet: a prepaid rupee balance for Higgsfield photos (receipt SL-SD-RCT-002).
// Saffron Labs records each recharge the shop pays for; every generated photo is charged at a fixed rupee price
// when it starts, and a photo that fails is refunded automatically. The ledger is append-only.
import { and, desc, gte, inArray, lt, sql } from 'drizzle-orm';
import type { Db, Executor } from '@/db/client';
import { ornamentGenerations, viewGenerations, walletEntries, type WalletItem } from '@/db/schema';
import { audit, type AdminCtx } from '@/lib/audit';
import { env } from '@/lib/env';
import { badRequest, forbidden } from '@/lib/errors';
import { formatINR } from '@/lib/money';
import { assertCan } from '@/lib/rbac';
import { getSettings, saveSettings, type Settings } from '@/lib/settings';

/** Serialises charges so two people generating at once cannot both spend the last rupees. */
const WALLET_LOCK = 7_202_612;

/** Saffron Labs runs the wallet: recharges and prices. With WALLET_ADMIN_EMAILS empty nobody can on the live site (the shop must not top up its own balance); on a developer's machine the owner may. */
export function isWalletManager(ctx: Pick<AdminCtx, 'email' | 'role'>): boolean {
  const list = env().WALLET_ADMIN_EMAILS.map((e) => e.toLowerCase());
  return list.length ? list.includes(ctx.email.toLowerCase()) : env().NODE_ENV !== 'production' && ctx.role === 'owner';
}
const assertManager = (ctx: AdminCtx) => { if (!isWalletManager(ctx)) throw forbidden(); };

export async function walletBalance(ex: Executor): Promise<number> {
  const [r] = await ex.select({ s: sql<string | null>`coalesce(sum(${walletEntries.amountPaise}), 0)` }).from(walletEntries);
  return Number(r?.s ?? 0);
}

const photoPrice = (s: Pick<Settings, 'aiSareePhotoPaise' | 'aiOrnamentPhotoPaise'>, item: WalletItem): number =>
  item === 'saree' ? s.aiSareePhotoPaise : s.aiOrnamentPhotoPaise;

export type WalletQuote = { eachPaise: number; totalPaise: number; balancePaise: number; enough: boolean; low: boolean };

/** What `count` photos of this kind would take from the wallet. Nothing is charged. */
export async function walletQuote(ex: Executor, item: WalletItem, count: number): Promise<WalletQuote> {
  const s = await getSettings(ex);
  const eachPaise = photoPrice(s, item);
  const balancePaise = await walletBalance(ex);
  const totalPaise = eachPaise * count;
  return { eachPaise, totalPaise, balancePaise, enough: balancePaise >= totalPaise, low: balancePaise - totalPaise < s.aiLowBalancePaise };
}

export function notEnoughMessage(q: WalletQuote, count: number): string {
  return `The AI photo wallet has ${formatINR(q.balancePaise)}, and ${count} photo${count === 1 ? ' needs' : 's need'} ${formatINR(q.totalPaise)}. Recharge the wallet first`;
}

/**
 * Charges one photo. Run inside the transaction that creates the generation row, so a photo is never made
 * without being paid for. Throws when the balance is too low.
 */
export async function chargePhoto(tx: Executor, p: { item: WalletItem; generationId: string; productId: string; label: string; costUsd: number | null; by: string }): Promise<number> {
  await tx.execute(sql`select pg_advisory_xact_lock(${WALLET_LOCK})`);
  const price = photoPrice(await getSettings(tx, { fresh: true }), p.item);
  const balance = await walletBalance(tx);
  if (balance < price) throw badRequest(`The AI photo wallet has ${formatINR(balance)}, not enough for another photo (${formatINR(price)}). Recharge the wallet first`);
  await tx.insert(walletEntries).values({
    kind: 'charge', amountPaise: -price, item: p.item, generationId: p.generationId, productId: p.productId, label: p.label,
    costUsd: p.costUsd == null ? null : String(p.costUsd), createdBy: p.by,
  });
  return price;
}

/**
 * Gives the money back for every charged photo that failed (could not start, Higgsfield failed, timed out or the
 * result could not be saved). Safe to call any number of times: each photo is refunded at most once.
 */
export async function refundFailed(ex: Executor): Promise<number> {
  const rows = await ex.execute(sql`
    insert into wallet_entries (kind, amount_paise, item, generation_id, product_id, label, note, created_by)
    select 'refund', -c.amount_paise, c.item, c.generation_id, c.product_id, c.label, 'Photo failed, money returned', 'system'
    from wallet_entries c
    where c.kind = 'charge' and c.amount_paise < 0
      and c.generation_id in (
        select id from view_generations where status = 'failed'
        union all select id from ornament_generations where status = 'failed')
      and not exists (select 1 from wallet_entries r where r.kind = 'refund' and r.generation_id = c.generation_id)
    on conflict do nothing
    returning id`);
  return Array.isArray(rows) ? rows.length : ((rows as { rows?: unknown[] }).rows?.length ?? 0);
}

// ───────── Saffron Labs: recharges, corrections, prices ─────────

const rupees = (v: number) => { if (!Number.isFinite(v)) throw badRequest('Enter an amount in rupees'); return Math.round(v * 100); };

export async function recordRecharge(db: Db, ctx: AdminCtx, amountRupees: number, note: string): Promise<number> {
  assertManager(ctx);
  return addRecharge(db, ctx, amountRupees, note);
}

async function addRecharge(db: Db, ctx: AdminCtx, amountRupees: number, note: string): Promise<number> {
  const paise = rupees(amountRupees);
  if (paise < 100 || paise > 10_000_000) throw badRequest('A recharge is between ₹1 and ₹1,00,000');
  const ref = note.trim().slice(0, 200);
  if (!ref) throw badRequest('Add the payment reference (UPI ref, invoice number) so the recharge can be traced');
  await db.transaction(async (tx) => {
    await tx.insert(walletEntries).values({ kind: 'recharge', amountPaise: paise, note: ref, createdBy: ctx.email });
    await audit(tx, ctx, 'wallet.recharge', 'wallet', '', null, { paise, note: ref });
  });
  return paise;
}

/** A correction, positive or negative. The ledger is never edited. */
export async function recordAdjustment(db: Db, ctx: AdminCtx, amountRupees: number, note: string): Promise<number> {
  assertManager(ctx);
  const paise = rupees(amountRupees);
  if (paise === 0 || Math.abs(paise) > 10_000_000) throw badRequest('A correction is between -₹1,00,000 and ₹1,00,000, and not zero');
  const why = note.trim().slice(0, 200);
  if (!why) throw badRequest('Say why the balance is being corrected');
  await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(${WALLET_LOCK})`);
    if (paise < 0 && (await walletBalance(tx)) + paise < 0) throw badRequest('That correction would take the wallet below zero');
    await tx.insert(walletEntries).values({ kind: 'adjustment', amountPaise: paise, note: why, createdBy: ctx.email });
    await audit(tx, ctx, 'wallet.adjust', 'wallet', '', null, { paise, note: why });
  });
  return paise;
}

export async function setWalletPrices(db: Db, ctx: AdminCtx, p: { sareeRupees: number; ornamentRupees: number; lowRupees: number }): Promise<boolean> {
  assertManager(ctx);
  return savePrices(db, ctx, p);
}

async function savePrices(db: Db, ctx: AdminCtx, p: { sareeRupees: number; ornamentRupees: number; lowRupees: number }): Promise<boolean> {
  const patch = { aiSareePhotoPaise: rupees(p.sareeRupees), aiOrnamentPhotoPaise: rupees(p.ornamentRupees), aiLowBalancePaise: rupees(p.lowRupees) };
  let saved: Awaited<ReturnType<typeof saveSettings>>;
  try { saved = await saveSettings(db, patch, ctx.email); } catch { throw badRequest('A photo price is between ₹1 and ₹1,000, and the warning level at most ₹1,00,000'); }
  const pick = (s: Settings) => ({ aiSareePhotoPaise: s.aiSareePhotoPaise, aiOrnamentPhotoPaise: s.aiOrnamentPhotoPaise, aiLowBalancePaise: s.aiLowBalancePaise });
  if (saved.changed) await audit(db, ctx, 'wallet.prices', 'settings', '', pick(saved.before), pick(saved.after));
  return saved.changed;
}

// ───────── the wallet page ─────────

/** Start of the current calendar month in India. */
export function monthStartIST(now = new Date()): Date {
  const IST = 5.5 * 3600_000;
  const d = new Date(now.getTime() + IST);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) - IST);
}

type WalletSummary = {
  balancePaise: number; lowPaise: number; sareePhotoPaise: number; ornamentPhotoPaise: number;
  month: { photos: number; spentPaise: number; refundedPaise: number; rechargedPaise: number; costUsd: number | null };
  pending: number; manager: boolean;
};

export async function walletSummary(db: Db, ctx: AdminCtx): Promise<WalletSummary> {
  assertCan(ctx.role, 'catalog.write');
  return summaryFor(db, isWalletManager(ctx), monthStartIST(), null);
}

/** Totals for [since, until) (until null = now). */
async function summaryFor(db: Db, manager: boolean, since: Date, until: Date | null): Promise<WalletSummary> {
  const s = await getSettings(db, { fresh: true });
  const range = until ? and(gte(walletEntries.createdAt, since), lt(walletEntries.createdAt, until)) : gte(walletEntries.createdAt, since);
  const [m] = await db.select({
    photos: sql<string>`count(*) filter (where ${walletEntries.kind} = 'charge')`,
    refunds: sql<string>`count(*) filter (where ${walletEntries.kind} = 'refund')`,
    spent: sql<string>`coalesce(-sum(${walletEntries.amountPaise}) filter (where ${walletEntries.kind} = 'charge'), 0)`,
    refunded: sql<string>`coalesce(sum(${walletEntries.amountPaise}) filter (where ${walletEntries.kind} = 'refund'), 0)`,
    recharged: sql<string>`coalesce(sum(${walletEntries.amountPaise}) filter (where ${walletEntries.kind} = 'recharge'), 0)`,
    cost: sql<string>`coalesce(sum(${walletEntries.costUsd}) filter (where ${walletEntries.kind} = 'charge' and ${walletEntries.generationId} not in (select r.generation_id from wallet_entries r where r.kind = 'refund' and r.generation_id is not null)), 0)`,
  }).from(walletEntries).where(range);
  const [pv] = await db.select({ n: sql<string>`count(*)` }).from(viewGenerations).where(inArray(viewGenerations.status, ['queued', 'in_progress']));
  const [po] = await db.select({ n: sql<string>`count(*)` }).from(ornamentGenerations).where(inArray(ornamentGenerations.status, ['queued', 'in_progress']));
  return {
    balancePaise: await walletBalance(db), lowPaise: s.aiLowBalancePaise, sareePhotoPaise: s.aiSareePhotoPaise, ornamentPhotoPaise: s.aiOrnamentPhotoPaise,
    month: {
      photos: Number(m?.photos ?? 0) - Number(m?.refunds ?? 0), spentPaise: Number(m?.spent ?? 0), refundedPaise: Number(m?.refunded ?? 0),
      rechargedPaise: Number(m?.recharged ?? 0), costUsd: manager ? Number(m?.cost ?? 0) : null,
    },
    pending: Number(pv?.n ?? 0) + Number(po?.n ?? 0), manager,
  };
}

type WalletRow = { id: string; kind: string; amountPaise: number; balancePaise: number; item: string | null; productId: string | null; label: string | null; note: string | null; createdBy: string; createdAt: Date; costUsd: number | null };

/** Newest first, with the balance after each entry. Higgsfield cost only for wallet managers. */
export async function walletHistory(db: Db, ctx: AdminCtx, opts: { page?: number; kind?: string } = {}): Promise<{ rows: WalletRow[]; pages: number }> {
  assertCan(ctx.role, 'catalog.write');
  const manager = isWalletManager(ctx);
  const per = 50;
  const page = Math.max(1, Math.floor(opts.page ?? 1));
  const kinds = opts.kind === 'recharge' ? ['recharge', 'adjustment'] : opts.kind === 'photos' ? ['charge', 'refund'] : null;
  const running = db.$with('running').as(db.select({
    id: walletEntries.id, kind: walletEntries.kind, amountPaise: walletEntries.amountPaise, item: walletEntries.item, productId: walletEntries.productId,
    label: walletEntries.label, note: walletEntries.note, createdBy: walletEntries.createdBy, createdAt: walletEntries.createdAt, costUsd: walletEntries.costUsd,
    balance: sql<string>`sum(${walletEntries.amountPaise}) over (order by ${walletEntries.createdAt}, ${walletEntries.id})`.as('balance'),
  }).from(walletEntries));
  const where = kinds ? inArray(running.kind, kinds as never) : undefined;
  const rows = await db.with(running).select().from(running).where(where).orderBy(desc(running.createdAt), desc(running.id)).limit(per).offset((page - 1) * per);
  const [c] = await db.with(running).select({ n: sql<string>`count(*)` }).from(running).where(where);
  return {
    rows: rows.map((r) => ({
      id: r.id, kind: r.kind, amountPaise: r.amountPaise, balancePaise: Number(r.balance), item: r.item, productId: r.productId, label: r.label,
      note: r.note, createdBy: r.createdBy, createdAt: r.createdAt, costUsd: manager && r.costUsd != null ? Number(r.costUsd) : null,
    })),
    pages: Math.max(1, Math.ceil(Number(c?.n ?? 0) / per)),
  };
}

/** Every entry in a month as CSV, for the monthly statement. */
export async function walletCsv(db: Db, ctx: AdminCtx, month: string): Promise<string> {
  assertCan(ctx.role, 'catalog.write');
  const manager = isWalletManager(ctx);
  const { from, to } = monthRange(month);
  const IST = 5.5 * 3600_000;
  const rows = await db.select().from(walletEntries).where(and(gte(walletEntries.createdAt, from), lt(walletEntries.createdAt, to))).orderBy(walletEntries.createdAt, walletEntries.id);
  // Text cells that start like a formula get a leading apostrophe so a spreadsheet shows them as text; numbers stay numbers.
  const q = (v: unknown) => {
    let s = v == null ? '' : String(v);
    if (typeof v === 'string' && !/^-?\d+(\.\d+)?$/.test(s) && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const head = ['Date (IST)', 'Type', 'Product', 'Photo', 'Amount (₹)', 'Note', 'By', ...(manager ? ['Higgsfield cost (USD)'] : [])];
  const lines = rows.map((r) => [
    new Date(r.createdAt.getTime() + IST).toISOString().replace('T', ' ').slice(0, 16), r.kind, r.productId, r.label,
    (r.amountPaise / 100).toFixed(2), r.note, r.createdBy, ...(manager ? [r.costUsd ?? ''] : []),
  ].map(q).join(','));
  return [head.map(q).join(','), ...lines].join('\n') + '\n';
}

export const WALLET_LABEL = (kind: string, item: string | null): string =>
  kind === 'recharge' ? 'Recharge' : kind === 'adjustment' ? 'Correction' : kind === 'refund' ? 'Refund' : item === 'ornament' ? 'Accessory photo' : 'Saree photo';


type CostFields = { usdEach: number | null; usdTotal: number | null; inrTotal: number | null; spentTodayUsd: number; capUsd: number; model: string };

/** The shop sees one rupee price per photo; the Higgsfield cost and daily limit are shown only to wallet managers. */
export function shopView<Q extends CostFields>(q: Q, ctx: Pick<AdminCtx, 'email' | 'role'>): Q & { showCost: boolean } {
  if (isWalletManager(ctx)) return { ...q, showCost: true };
  return { ...q, usdEach: null, usdTotal: null, inrTotal: null, spentTodayUsd: 0, capUsd: 0, model: '', showCost: false };
}

/** "2026-12" → the start and end of that month in India. */
function monthRange(month: string): { from: Date; to: Date } {
  const m = /^(\d{4})-(\d{2})$/.exec(month);
  if (!m || Number(m[2]) < 1 || Number(m[2]) > 12) throw badRequest('Month must look like 2026-12');
  const IST = 5.5 * 3600_000;
  return { from: new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, 1) - IST), to: new Date(Date.UTC(Number(m[1]), Number(m[2]), 1) - IST) };
}

// ───────── Saffron Labs console (server-to-server, see app/api/v1/ops/wallet) ─────────

/** Who the console acts as, in the ledger and the audit log. */
const opsCtx = (by: string): AdminCtx => ({ id: '00000000-0000-0000-0000-000000000000', email: `console:${by.trim().slice(0, 120) || 'saffron-labs'}`, role: 'owner', ip: 'console', ua: 'saffron-labs-console' });

export async function opsSummary(db: Db, month?: string) {
  const { from, to } = month ? monthRange(month) : { from: monthStartIST(), to: null };
  const s = await summaryFor(db, true, from, to);
  const IST = 5.5 * 3600_000;
  const label = new Date(from.getTime() + IST).toISOString().slice(0, 7);
  return {
    client: 'sopanam-drapes', currency: 'INR', balancePaise: s.balancePaise, lowBalancePaise: s.lowPaise, low: s.balancePaise < s.lowPaise,
    prices: { sareePhotoPaise: s.sareePhotoPaise, ornamentPhotoPaise: s.ornamentPhotoPaise },
    month: { month: label, photos: s.month.photos, spentPaise: s.month.spentPaise, refundedPaise: s.month.refundedPaise, rechargedPaise: s.month.rechargedPaise, higgsfieldCostUsd: s.month.costUsd ?? 0 },
    pendingPhotos: s.pending, generatedAt: new Date().toISOString(),
  };
}

export async function opsEntries(db: Db, month: string) {
  const { from, to } = monthRange(month);
  const rows = await db.select().from(walletEntries).where(and(gte(walletEntries.createdAt, from), lt(walletEntries.createdAt, to))).orderBy(walletEntries.createdAt, walletEntries.id).limit(5000);
  return rows.map((r) => ({
    id: r.id, kind: r.kind, amountPaise: r.amountPaise, item: r.item, productId: r.productId, label: r.label, note: r.note,
    higgsfieldCostUsd: r.costUsd == null ? null : Number(r.costUsd), createdBy: r.createdBy, createdAt: r.createdAt.toISOString(),
  }));
}

/** Records a recharge from the console. A payment reference is used once: a repeat returns the first recharge. */
export async function opsRecharge(db: Db, p: { amountRupees?: unknown; reference?: unknown; recordedBy?: unknown }) {
  const reference = typeof p.reference === 'string' ? p.reference.trim() : '';
  const [dup] = reference ? await db.select().from(walletEntries).where(and(sql`${walletEntries.kind} = 'recharge'`, sql`${walletEntries.note} = ${reference.slice(0, 200)}`)).limit(1) : [];
  if (dup) return { duplicate: true, id: dup.id, amountPaise: dup.amountPaise, balancePaise: await walletBalance(db) };
  const amount = typeof p.amountRupees === 'number' ? p.amountRupees : Number.NaN;
  const paise = await addRecharge(db, opsCtx(typeof p.recordedBy === 'string' ? p.recordedBy : ''), amount, reference);
  return { duplicate: false, amountPaise: paise, balancePaise: await walletBalance(db) };
}

export async function opsSetPrices(db: Db, p: { sareePhotoRupees?: unknown; ornamentPhotoRupees?: unknown; lowBalanceRupees?: unknown; recordedBy?: unknown }) {
  const n = (v: unknown) => (typeof v === 'number' ? v : Number.NaN);
  await savePrices(db, opsCtx(typeof p.recordedBy === 'string' ? p.recordedBy : ''), { sareeRupees: n(p.sareePhotoRupees), ornamentRupees: n(p.ornamentPhotoRupees), lowRupees: n(p.lowBalanceRupees) });
  return (await opsSummary(db)).prices;
}

/** Photos in one full set: a saree's four missing views (close-up, back, pallu, weave), an accessory's worn and close-up shots. */
const SAREE_SET = 4;
const ORNAMENT_SET = 2;

/** The small wallet card on the dashboard. */
export async function walletCard(db: Db) {
  const s = await getSettings(db);
  const balancePaise = await walletBalance(db);
  const per = (each: number, n: number) => Math.max(0, Math.floor(balancePaise / (each * n)));
  return {
    balancePaise, sarees: per(s.aiSareePhotoPaise, SAREE_SET), ornaments: per(s.aiOrnamentPhotoPaise, ORNAMENT_SET),
    sareeSet: SAREE_SET, ornamentSet: ORNAMENT_SET, low: balancePaise < s.aiLowBalancePaise, href: '/admin/wallet',
  };
}

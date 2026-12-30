import { sql } from 'drizzle-orm';
import {
  bigint, bigserial, boolean, check, customType, date, index, integer, jsonb, numeric, pgTable, primaryKey, text,
  timestamp, uniqueIndex, uuid,
} from 'drizzle-orm/pg-core';

// All money is stored as integer paise. Never floats.

/**
 * A jsonb column whose value can be plain text. Drizzle's own jsonb parses a text value a second time when reading, so
 * "9962356655" comes back as a number and "true" as a yes or no. The database driver has already parsed it once.
 */
const jsonValue = customType<{ data: unknown; driverData: unknown }>({
  dataType: () => 'jsonb',
  toDriver: (value) => JSON.stringify(value),
  fromDriver: (value) => value,
});

export const SLOTS = ['necklace', 'bangles', 'earrings', 'ring', 'anklet', 'bracelet', 'waistband'] as const;
export type Slot = (typeof SLOTS)[number];

export const WORLDS = ['bridal', 'festive', 'celebrations', 'occasions', 'everyday'] as const;
export type World = (typeof WORLDS)[number];
/**
 * The shop pages an admin can put a saree on. Celebrations was merged into Festive (Dec 2026): it stays in WORLDS so
 * older rows still validate, the shop shows those sarees on Festive, and saving a saree from the admin moves it there.
 */
export const SHOP_PAGES = ['bridal', 'festive', 'occasions', 'everyday'] as const satisfies readonly World[];
/** Older 'celebrations' → 'festive', without duplicates. */
export const shopPagesOf = (worlds: readonly string[]): World[] => [...new Set(worlds.map((w) => (w === 'celebrations' ? 'festive' : w)))].filter((w): w is World => (WORLDS as readonly string[]).includes(w));

export const ORDER_STATUSES = [
  'pending_payment', 'placed', 'confirmed', 'packed', 'shipped', 'delivered',
  'return_requested', 'returned', 'cancelled', 'closed',
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const PAYMENT_STATUSES = [
  'unpaid', 'paid', 'cod_pending', 'cod_collected', 'refund_pending', 'refunded', 'partially_refunded', 'failed',
] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const ADMIN_ROLES = ['owner', 'manager', 'staff'] as const;
export type AdminRole = (typeof ADMIN_ROLES)[number];

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });
const createdAt = () => ts('created_at').notNull().defaultNow();
const updatedAt = () => ts('updated_at').notNull().defaultNow();

// ───────────────────────── Catalogue ─────────────────────────

/** The Styling Room's photo views, in the order the storefront shows them. */
export const VIEW_KEYS = ['model', 'close', 'back', 'pallu', 'detail'] as const;
export type ViewKey = (typeof VIEW_KEYS)[number];
export const VIEW_LABELS: Record<ViewKey, string> = { model: 'Full view', close: 'Close-up', back: 'Back', pallu: 'Pallu', detail: 'The weave' };
/** AI photos for the Styling Room's three style suggestions (Classic pairing, Light touch, Full bridal): the saree worn with that look's accessories. */
export const LOOK_KEYS = ['default', 'light', 'bridal'] as const;
export type LookKey = (typeof LOOK_KEYS)[number];
export const LOOK_TARGETS = ['look_default', 'look_light', 'look_bridal'] as const;
export type LookTarget = (typeof LOOK_TARGETS)[number];
export const LOOK_TARGET_LABELS: Record<LookTarget, string> = { look_default: 'Classic pairing look', look_light: 'Light touch look', look_bridal: 'Full bridal look' };
/** What a saree generation makes: one of the five views, or a look photo. */
export const GEN_TARGETS = [...VIEW_KEYS, ...LOOK_TARGETS] as const;
export type GenTarget = (typeof GEN_TARGETS)[number];
export const isLookTarget = (t: string): t is LookTarget => (LOOK_TARGETS as readonly string[]).includes(t);
export const genLabel = (t: GenTarget): string => (isLookTarget(t) ? LOOK_TARGET_LABELS[t] : VIEW_LABELS[t]);
export type Intake = {
  batch?: string;
  source?: string;
  nameFromFile?: boolean;
  ai?: 'pending' | 'done' | 'failed';
  aiError?: string;
  aiAt?: string;
};

export const sarees = pgTable('sarees', {
  id: text('id').primaryKey(), // SA00001
  name: text('name').notNull(),
  colour: text('colour').notNull().default(''),
  fabric: text('fabric').notNull().default(''),
  description: text('description').notNull().default(''),
  highlights: text('highlights').array().notNull().default(sql`'{}'::text[]`),
  blouseType: text('blouse_type', { enum: ['unstitched', 'stitched', 'none'] }).notNull().default('unstitched'),
  worlds: text('worlds').array().notNull().default(sql`'{}'::text[]`),
  tags: text('tags').array().notNull().default(sql`'{}'::text[]`),
  mrpPaise: integer('mrp_paise').notNull(),
  discountPercent: integer('discount_percent').notNull().default(0),
  discountStartsAt: ts('discount_starts_at'),
  discountEndsAt: ts('discount_ends_at'),
  stock: integer('stock').notNull().default(0),
  lowStockThreshold: integer('low_stock_threshold').notNull().default(5),
  images: text('images').array().notNull().default(sql`'{}'::text[]`),
  specs: jsonb('specs').$type<Record<string, string>>().notNull().default(sql`'{}'::jsonb`),
  /** Styling Room photo for each view ('model' is the full view). Every URL here is also in `images`. */
  views: jsonb('views').$type<Partial<Record<ViewKey, string>>>().notNull().default(sql`'{}'::jsonb`),
  /** Bulk-upload bookkeeping: which batch and file group it came from, and the AI auto-fill state. */
  intake: jsonb('intake').$type<Intake>().notNull().default(sql`'{}'::jsonb`),
  status: text('status', { enum: ['active', 'draft', 'archived'] }).notNull().default('draft'),
  position: integer('position').notNull().default(0),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  // A draft from bulk upload may wait for its price; nothing without a price can go live.
  check('sarees_mrp_positive', sql`${t.mrpPaise} > 0 or ${t.status} <> 'active'`),
  check('sarees_discount_range', sql`${t.discountPercent} between 0 and 90`),
  check('sarees_stock_nonneg', sql`${t.stock} >= 0`),
  index('sarees_status_idx').on(t.status),
]);

export const GENERATION_STATUSES = ['queued', 'in_progress', 'ready', 'failed', 'approved', 'rejected'] as const;
/** A Styling Room photo made by Higgsfield from the saree's real photos. It is used only after an admin approves it. */
export const viewGenerations = pgTable('view_generations', {
  id: uuid('id').primaryKey().defaultRandom(),
  sareeId: text('saree_id').notNull().references(() => sarees.id, { onDelete: 'cascade' }),
  view: text('view', { enum: GEN_TARGETS }).notNull(),
  status: text('status', { enum: GENERATION_STATUSES }).notNull().default('queued'),
  requestId: text('request_id'),
  model: text('model').notNull(),
  prompt: text('prompt').notNull(),
  sourceUrls: text('source_urls').array().notNull().default(sql`'{}'::text[]`),
  resultUrl: text('result_url'),
  costUsd: numeric('cost_usd', { precision: 10, scale: 4 }),
  error: text('error'),
  createdBy: text('created_by').notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  index('view_generations_saree_idx').on(t.sareeId),
  uniqueIndex('view_generations_request_idx').on(t.requestId),
]);

/** The three photos every ornament should have: the product itself, then two worn/close-up shots. */
export const SHOT_KEYS = ['product', 'worn', 'close'] as const;
export type ShotKey = (typeof SHOT_KEYS)[number];

/** A worn or close-up ornament photo made by Higgsfield from the product photo. Used only after an admin approves it. */
export const ornamentGenerations = pgTable('ornament_generations', {
  id: uuid('id').primaryKey().defaultRandom(),
  ornamentId: text('ornament_id').notNull().references(() => ornaments.id, { onDelete: 'cascade' }),
  shot: text('shot', { enum: SHOT_KEYS }).notNull(),
  status: text('status', { enum: GENERATION_STATUSES }).notNull().default('queued'),
  requestId: text('request_id'),
  model: text('model').notNull(),
  prompt: text('prompt').notNull(),
  sourceUrls: text('source_urls').array().notNull().default(sql`'{}'::text[]`),
  resultUrl: text('result_url'),
  costUsd: numeric('cost_usd', { precision: 10, scale: 4 }),
  error: text('error'),
  createdBy: text('created_by').notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  index('ornament_generations_ornament_idx').on(t.ornamentId),
  uniqueIndex('ornament_generations_request_idx').on(t.requestId),
]);

// ───────────────────────── AI photo wallet ─────────────────────────

/** A prepaid rupee wallet for AI photos: recharges add to it, each generated photo is charged when it starts, and a failed one is refunded. */
export const WALLET_KINDS = ['recharge', 'charge', 'refund', 'adjustment'] as const;
export type WalletKind = (typeof WALLET_KINDS)[number];
export const WALLET_ITEMS = ['saree', 'ornament'] as const;
export type WalletItem = (typeof WALLET_ITEMS)[number];

/** Append-only ledger: the balance is the sum of amount_paise (positive adds money, negative spends it). */
export const walletEntries = pgTable('wallet_entries', {
  id: uuid('id').primaryKey().defaultRandom(),
  kind: text('kind', { enum: WALLET_KINDS }).notNull(),
  amountPaise: integer('amount_paise').notNull(),
  item: text('item', { enum: WALLET_ITEMS }),
  /** The view_generations or ornament_generations row a charge or refund belongs to. */
  generationId: uuid('generation_id'),
  /** Saree or ornament id (SA00011, OR00003). */
  productId: text('product_id'),
  label: text('label'),
  /** What Higgsfield charged for this photo. Shown only to the people who run the wallet. */
  costUsd: numeric('cost_usd', { precision: 10, scale: 4 }),
  note: text('note'),
  createdBy: text('created_by').notNull(),
  createdAt: createdAt(),
}, (t) => [
  index('wallet_entries_created_idx').on(t.createdAt),
  uniqueIndex('wallet_entries_generation_idx').on(t.kind, t.generationId).where(sql`${t.generationId} is not null`),
]);

export const ornaments = pgTable('ornaments', {
  id: text('id').primaryKey(), // OR00001
  slot: text('slot', { enum: SLOTS }).notNull(),
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  highlights: text('highlights').array().notNull().default(sql`'{}'::text[]`),
  material: text('material').notNull().default('Fashion jewellery'),
  mrpPaise: integer('mrp_paise').notNull(),
  discountPercent: integer('discount_percent').notNull().default(0),
  discountStartsAt: ts('discount_starts_at'),
  discountEndsAt: ts('discount_ends_at'),
  stock: integer('stock').notNull().default(0),
  lowStockThreshold: integer('low_stock_threshold').notNull().default(5),
  images: text('images').array().notNull().default(sql`'{}'::text[]`),
  /** Which photo is the product shot, the worn shot and the close-up. Every URL here is also in `images`. */
  shots: jsonb('shots').$type<Partial<Record<ShotKey, string>>>().notNull().default(sql`'{}'::jsonb`),
  specs: jsonb('specs').$type<Record<string, string>>().notNull().default(sql`'{}'::jsonb`),
  status: text('status', { enum: ['active', 'draft', 'archived'] }).notNull().default('draft'),
  position: integer('position').notNull().default(0),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  check('ornaments_mrp_positive', sql`${t.mrpPaise} > 0`),
  check('ornaments_discount_range', sql`${t.discountPercent} between 0 and 90`),
  check('ornaments_stock_nonneg', sql`${t.stock} >= 0`),
  index('ornaments_slot_idx').on(t.slot),
]);

export const defaultLooks = pgTable('default_looks', {
  sareeId: text('saree_id').notNull().references(() => sarees.id, { onDelete: 'cascade' }),
  ornamentId: text('ornament_id').notNull().references(() => ornaments.id, { onDelete: 'cascade' }),
}, (t) => [primaryKey({ columns: [t.sareeId, t.ornamentId] })]);

// ───────────────────────── Customers ─────────────────────────

export const customers = pgTable('customers', {
  id: uuid('id').primaryKey().defaultRandom(),
  phone: text('phone').unique(), // E.164, +91XXXXXXXXXX. Null for customers who signed in with Google and have not added a number yet
  googleSub: text('google_sub').unique(), // Google's stable account id. Links by this, never by email, because a profile email is not verified
  name: text('name').notNull().default(''),
  email: text('email'),
  dob: date('dob'),
  status: text('status', { enum: ['active', 'blocked'] }).notNull().default('active'),
  marketingOptIn: boolean('marketing_opt_in').notNull().default(false),
  createdAt: createdAt(),
  lastLoginAt: ts('last_login_at'),
}, (t) => [
  check('customers_phone_format', sql`${t.phone} IS NULL OR ${t.phone} ~ '^\\+91[6-9][0-9]{9}$'`),
  check('customers_has_identity', sql`${t.phone} IS NOT NULL OR ${t.googleSub} IS NOT NULL`),
]);

export const addresses = pgTable('addresses', {
  id: uuid('id').primaryKey().defaultRandom(),
  customerId: uuid('customer_id').notNull().references(() => customers.id, { onDelete: 'cascade' }),
  label: text('label').notNull().default('Home'),
  name: text('name').notNull(),
  phone: text('phone').notNull(),
  line1: text('line1').notNull(),
  line2: text('line2').notNull().default(''),
  city: text('city').notNull(),
  state: text('state').notNull(),
  pincode: text('pincode').notNull(),
  isDefault: boolean('is_default').notNull().default(false),
  deletedAt: ts('deleted_at'),
  createdAt: createdAt(),
}, (t) => [index('addresses_customer_idx').on(t.customerId)]);

export const wishlist = pgTable('wishlist', {
  customerId: uuid('customer_id').notNull().references(() => customers.id, { onDelete: 'cascade' }),
  sareeId: text('saree_id').notNull().references(() => sarees.id, { onDelete: 'cascade' }),
  createdAt: createdAt(),
}, (t) => [primaryKey({ columns: [t.customerId, t.sareeId] })]);

export const sessions = pgTable('sessions', {
  idHash: text('id_hash').primaryKey(), // HMAC of the opaque cookie token; the raw token is never stored
  customerId: uuid('customer_id').notNull().references(() => customers.id, { onDelete: 'cascade' }),
  createdAt: createdAt(),
  expiresAt: ts('expires_at').notNull(),
  absoluteExpiresAt: ts('absolute_expires_at').notNull(),
  lastSeenAt: ts('last_seen_at').notNull().defaultNow(),
  ip: text('ip'),
  userAgent: text('user_agent'),
}, (t) => [index('sessions_customer_idx').on(t.customerId)]);

export const otpChallenges = pgTable('otp_challenges', {
  id: uuid('id').primaryKey().defaultRandom(),
  phone: text('phone').notNull(),
  codeHash: text('code_hash').notNull(),
  expiresAt: ts('expires_at').notNull(),
  attempts: integer('attempts').notNull().default(0),
  consumedAt: ts('consumed_at'),
  ip: text('ip'),
  createdAt: createdAt(),
}, (t) => [index('otp_phone_idx').on(t.phone, t.createdAt)]);

// ───────────────────────── Orders ─────────────────────────

export const orders = pgTable('orders', {
  id: uuid('id').primaryKey().defaultRandom(),
  number: text('number').notNull().unique(), // SD-26-000123
  customerId: uuid('customer_id').notNull().references(() => customers.id),
  status: text('status', { enum: ORDER_STATUSES }).notNull(),
  paymentMethod: text('payment_method', { enum: ['online', 'cod'] }).notNull(),
  paymentStatus: text('payment_status', { enum: PAYMENT_STATUSES }).notNull().default('unpaid'),
  mrpTotalPaise: integer('mrp_total_paise').notNull(),
  subtotalPaise: integer('subtotal_paise').notNull(), // after item discounts, before bundle/promo
  bundleDiscountPaise: integer('bundle_discount_paise').notNull().default(0),
  promoCode: text('promo_code'),
  promoDiscountPaise: integer('promo_discount_paise').notNull().default(0),
  shippingPaise: integer('shipping_paise').notNull().default(0),
  codFeePaise: integer('cod_fee_paise').notNull().default(0),
  totalPaise: integer('total_paise').notNull(),
  address: jsonb('address').$type<OrderAddress>().notNull(),
  contactPhone: text('contact_phone').notNull(),
  contactEmail: text('contact_email'),
  razorpayOrderId: text('razorpay_order_id').unique(),
  reservedUntil: ts('reserved_until'),
  idempotencyKey: text('idempotency_key'),
  trackingCarrier: text('tracking_carrier'),
  trackingAwb: text('tracking_awb'),
  shippedAt: ts('shipped_at'),
  deliveredAt: ts('delivered_at'),
  cancelledAt: ts('cancelled_at'),
  cancelReason: text('cancel_reason'),
  customerNote: text('customer_note').notNull().default(''),
  adminNote: text('admin_note').notNull().default(''),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  uniqueIndex('orders_idem_idx').on(t.customerId, t.idempotencyKey),
  index('orders_status_idx').on(t.status, t.createdAt),
  index('orders_customer_idx').on(t.customerId, t.createdAt),
  check('orders_total_nonneg', sql`${t.totalPaise} >= 0`),
]);

export type OrderAddress = {
  name: string; phone: string; line1: string; line2: string; city: string; state: string; pincode: string;
};

export const orderItems = pgTable('order_items', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  orderId: uuid('order_id').notNull().references(() => orders.id, { onDelete: 'cascade' }),
  lookIndex: integer('look_index').notNull(),
  kind: text('kind', { enum: ['saree', 'ornament'] }).notNull(),
  productId: text('product_id').notNull(),
  name: text('name').notNull(),
  slot: text('slot'),
  mrpPaise: integer('mrp_paise').notNull(),
  unitPricePaise: integer('unit_price_paise').notNull(),
  qty: integer('qty').notNull(),
  discountPaise: integer('discount_paise').notNull().default(0), // allocated bundle discount for the whole line
}, (t) => [index('order_items_order_idx').on(t.orderId), check('order_items_qty', sql`${t.qty} between 1 and 10`)]);

export const orderEvents = pgTable('order_events', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  orderId: uuid('order_id').notNull().references(() => orders.id, { onDelete: 'cascade' }),
  fromStatus: text('from_status'),
  toStatus: text('to_status').notNull(),
  actorType: text('actor_type', { enum: ['customer', 'admin', 'system', 'razorpay'] }).notNull(),
  actorId: text('actor_id'),
  note: text('note').notNull().default(''),
  createdAt: createdAt(),
}, (t) => [index('order_events_order_idx').on(t.orderId, t.createdAt)]);

export const payments = pgTable('payments', {
  id: uuid('id').primaryKey().defaultRandom(),
  orderId: uuid('order_id').notNull().references(() => orders.id),
  provider: text('provider', { enum: ['razorpay', 'cod'] }).notNull(),
  providerOrderId: text('provider_order_id'),
  providerPaymentId: text('provider_payment_id').unique(),
  amountPaise: integer('amount_paise').notNull(),
  status: text('status', { enum: ['created', 'captured', 'failed', 'refunded'] }).notNull().default('created'),
  method: text('method'),
  error: jsonb('error'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [index('payments_order_idx').on(t.orderId)]);

export const refunds = pgTable('refunds', {
  id: uuid('id').primaryKey().defaultRandom(),
  orderId: uuid('order_id').notNull().references(() => orders.id),
  paymentId: uuid('payment_id').references(() => payments.id),
  amountPaise: integer('amount_paise').notNull(),
  providerRefundId: text('provider_refund_id').unique(),
  status: text('status', { enum: ['initiated', 'processed', 'failed', 'manual'] }).notNull(),
  reason: text('reason').notNull().default(''),
  createdBy: text('created_by').notNull(),
  createdAt: createdAt(),
}, (t) => [index('refunds_order_idx').on(t.orderId), check('refunds_amount_pos', sql`${t.amountPaise} > 0`)]);

export const returnRequests = pgTable('return_requests', {
  id: uuid('id').primaryKey().defaultRandom(),
  orderId: uuid('order_id').notNull().references(() => orders.id).unique(),
  reason: text('reason').notNull(),
  status: text('status', { enum: ['requested', 'approved', 'rejected', 'received', 'refunded'] }).notNull().default('requested'),
  adminNote: text('admin_note').notNull().default(''),
  createdAt: createdAt(),
  resolvedAt: ts('resolved_at'),
});

export const webhookEvents = pgTable('webhook_events', {
  eventId: text('event_id').primaryKey(),
  type: text('type').notNull(),
  payload: jsonb('payload').notNull(),
  receivedAt: ts('received_at').notNull().defaultNow(),
  processedAt: ts('processed_at'),
  error: text('error'),
});

// ───────────────────────── Promotions ─────────────────────────

export const promoCodes = pgTable('promo_codes', {
  code: text('code').primaryKey(), // upper-case
  kind: text('kind', { enum: ['percent', 'flat'] }).notNull(),
  value: integer('value').notNull(), // percent (1-90) or paise
  minSubtotalPaise: integer('min_subtotal_paise').notNull().default(0),
  maxDiscountPaise: integer('max_discount_paise'),
  startsAt: ts('starts_at'),
  endsAt: ts('ends_at'),
  usageLimit: integer('usage_limit'),
  usedCount: integer('used_count').notNull().default(0),
  perCustomerLimit: integer('per_customer_limit').notNull().default(1),
  active: boolean('active').notNull().default(true),
  note: text('note').notNull().default(''),
  createdAt: createdAt(),
}, (t) => [check('promo_value_pos', sql`${t.value} > 0`)]);

export const promoRedemptions = pgTable('promo_redemptions', {
  orderId: uuid('order_id').primaryKey().references(() => orders.id, { onDelete: 'cascade' }),
  code: text('code').notNull().references(() => promoCodes.code),
  customerId: uuid('customer_id').notNull().references(() => customers.id),
  createdAt: createdAt(),
}, (t) => [index('promo_redemptions_code_idx').on(t.code, t.customerId)]);

// ───────────────────────── Inventory ─────────────────────────

export const stockMovements = pgTable('stock_movements', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  productKind: text('product_kind', { enum: ['saree', 'ornament'] }).notNull(),
  productId: text('product_id').notNull(),
  delta: integer('delta').notNull(),
  reason: text('reason', { enum: ['initial', 'order', 'cancel', 'expire', 'return', 'adjust'] }).notNull(),
  orderId: uuid('order_id'),
  actor: text('actor').notNull(),
  note: text('note').notNull().default(''),
  createdAt: createdAt(),
}, (t) => [index('stock_movements_product_idx').on(t.productKind, t.productId, t.createdAt)]);

// ───────────────────────── Settings ─────────────────────────

export const settings = pgTable('settings', {
  key: text('key').primaryKey(),
  value: jsonValue('value').notNull(),
  updatedAt: updatedAt(),
  updatedBy: text('updated_by'),
});

// ───────────────────────── Admin ─────────────────────────

export const adminUsers = pgTable('admin_users', {
  id: uuid('id').primaryKey().defaultRandom(),
  email: text('email').notNull().unique(),
  name: text('name').notNull(),
  passwordHash: text('password_hash').notNull(),
  role: text('role', { enum: ADMIN_ROLES }).notNull(),
  totpSecretEnc: text('totp_secret_enc'),
  totpLastStep: bigint('totp_last_step', { mode: 'number' }).notNull().default(0),
  failedAttempts: integer('failed_attempts').notNull().default(0),
  lockedUntil: ts('locked_until'),
  active: boolean('active').notNull().default(true),
  lastLoginAt: ts('last_login_at'),
  createdAt: createdAt(),
}, (t) => [check('admin_email_lower', sql`${t.email} = lower(${t.email})`)]);

export const adminSessions = pgTable('admin_sessions', {
  idHash: text('id_hash').primaryKey(),
  adminId: uuid('admin_id').notNull().references(() => adminUsers.id, { onDelete: 'cascade' }),
  stage: text('stage', { enum: ['password', 'full'] }).notNull(),
  createdAt: createdAt(),
  expiresAt: ts('expires_at').notNull(), // absolute
  lastSeenAt: ts('last_seen_at').notNull().defaultNow(),
  ip: text('ip'),
  userAgent: text('user_agent'),
}, (t) => [index('admin_sessions_admin_idx').on(t.adminId)]);

// Append-only. A trigger (see drizzle/*_hardening.sql) rejects UPDATE and DELETE.
export const auditLog = pgTable('audit_log', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  adminId: uuid('admin_id'),
  adminEmail: text('admin_email').notNull(),
  action: text('action').notNull(),
  entity: text('entity').notNull(),
  entityId: text('entity_id').notNull().default(''),
  before: jsonb('before'),
  after: jsonb('after'),
  ip: text('ip'),
  userAgent: text('user_agent'),
  createdAt: createdAt(),
}, (t) => [index('audit_created_idx').on(t.createdAt), index('audit_entity_idx').on(t.entity, t.entityId)]);

export const rateLimits = pgTable('rate_limits', {
  key: text('key').notNull(),
  windowStart: bigint('window_start', { mode: 'number' }).notNull(),
  count: integer('count').notNull().default(0),
}, (t) => [primaryKey({ columns: [t.key, t.windowStart] })]);

// ---- WhatsApp messages sent to customers at each order stage ----
export const WA_STAGES = ['booked', 'packed', 'shipped', 'delivered', 'cancelled'] as const;
export type WaStage = (typeof WA_STAGES)[number];

/** One row per stage the owner has touched; a missing row means "off, default template name". */
export const whatsappTemplates = pgTable('whatsapp_templates', {
  stage: text('stage', { enum: WA_STAGES }).primaryKey(),
  enabled: boolean('enabled').notNull().default(false),
  templateName: text('template_name').notNull().default(''),
  language: text('language').notNull().default('en'),
  updatedBy: text('updated_by'),
  updatedAt: updatedAt(),
});

/** Log of every attempt, so the owner can see what a customer was sent and why something failed. */
export const whatsappMessages = pgTable('whatsapp_messages', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  orderId: uuid('order_id').references(() => orders.id, { onDelete: 'set null' }),
  orderNumber: text('order_number').notNull().default(''),
  stage: text('stage').notNull(), // a stage, or 'test'
  toPhone: text('to_phone').notNull(),
  status: text('status', { enum: ['sent', 'failed'] }).notNull(),
  waMessageId: text('wa_message_id'),
  error: text('error'),
  createdAt: createdAt(),
}, (t) => [index('wa_messages_created_idx').on(t.createdAt), index('wa_messages_order_idx').on(t.orderId, t.stage)]);

// ───────────────────────── Reviews ─────────────────────────

export const REVIEW_STATUSES = ['pending', 'approved', 'rejected'] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

/**
 * Ratings and reviews. Only a customer whose order with that product was delivered can write one (checked in the
 * service), one per customer per product. Nothing shows on the site until the shop approves it on /admin/reviews.
 */
export const reviews = pgTable('reviews', {
  id: uuid('id').primaryKey().defaultRandom(),
  kind: text('kind', { enum: ['saree', 'ornament'] }).notNull(),
  productId: text('product_id').notNull(),
  customerId: uuid('customer_id').notNull().references(() => customers.id, { onDelete: 'cascade' }),
  orderId: uuid('order_id').notNull().references(() => orders.id, { onDelete: 'cascade' }),
  rating: integer('rating').notNull(),
  title: text('title').notNull().default(''),
  body: text('body').notNull().default(''),
  authorName: text('author_name').notNull().default(''), // "Asha K.", made from the customer's name when they write it
  city: text('city').notNull().default(''),
  status: text('status', { enum: REVIEW_STATUSES }).notNull().default('pending'),
  rejectReason: text('reject_reason'),
  reply: text('reply').notNull().default(''), // the shop's public answer
  moderatedBy: text('moderated_by'),
  moderatedAt: ts('moderated_at'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  uniqueIndex('reviews_customer_product_idx').on(t.customerId, t.kind, t.productId),
  index('reviews_product_idx').on(t.kind, t.productId, t.status),
  index('reviews_status_idx').on(t.status, t.createdAt),
  check('reviews_rating', sql`${t.rating} between 1 and 5`),
]);

/** Every table name, for test resets and tooling. */
export const tableNames = [
  'sarees', 'ornaments', 'default_looks', 'customers', 'addresses', 'wishlist', 'sessions', 'otp_challenges', 'orders', 'order_items',
  'order_events', 'payments', 'refunds', 'return_requests', 'webhook_events', 'promo_codes', 'promo_redemptions', 'stock_movements',
  'settings', 'admin_users', 'admin_sessions', 'audit_log', 'rate_limits', 'view_generations', 'whatsapp_templates', 'whatsapp_messages',
  'wallet_entries', 'reviews',
] as const;

// ---- Intelligence room: first-party, anonymous traffic. No IP addresses are stored. ----
export const visitorSessions = pgTable('visitor_sessions', {
  id: text('id').primaryKey(), // random per browser session
  visitorId: text('visitor_id').notNull(), // random per browser, kept in localStorage
  firstSeen: ts('first_seen').notNull().defaultNow(),
  lastSeen: ts('last_seen').notNull().defaultNow(),
  landingPath: text('landing_path').notNull().default('/'),
  lastPath: text('last_path').notNull().default('/'),
  referrer: text('referrer').notNull().default(''), // host only
  source: text('source').notNull().default('Direct'),
  device: text('device').notNull().default('desktop'),
  isNew: boolean('is_new').notNull().default(false),
  pageviews: integer('pageviews').notNull().default(0),
}, (t) => [index('vs_last_seen_idx').on(t.lastSeen), index('vs_first_seen_idx').on(t.firstSeen)]);

export const analyticsEvents = pgTable('analytics_events', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  sessionId: text('session_id').notNull(),
  visitorId: text('visitor_id').notNull(),
  type: text('type').notNull(), // pageview | view_product | add_to_cart | begin_checkout | purchase
  path: text('path').notNull().default(''),
  pid: text('pid'),
  label: text('label'),
  valuePaise: integer('value_paise'),
  createdAt: createdAt(),
}, (t) => [index('ae_created_idx').on(t.createdAt), index('ae_type_created_idx').on(t.type, t.createdAt)]);

export const leads = pgTable('leads', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull().default(''),
  phone: text('phone').notNull().unique(), // 10-digit Indian mobile
  via: text('via').notNull().default('hold'),
  visitorId: text('visitor_id'),
  convertedAt: ts('converted_at'),
  orderValuePaise: integer('order_value_paise'),
  createdAt: createdAt(),
  updatedAt: ts('updated_at').notNull().defaultNow(),
}, (t) => [index('leads_created_idx').on(t.createdAt)]);

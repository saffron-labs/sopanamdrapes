import { z } from 'zod';

const bool = z.enum(['0', '1', 'true', 'false']).transform((v) => v === '1' || v === 'true');
const csv = z.string().transform((v) => v.split(',').map((s) => s.trim()).filter(Boolean));

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  APP_ORIGIN: z.string().url().default('http://localhost:3000'),
  ALLOWED_ORIGINS: csv.default([]),
  TRUST_PROXY: bool.default(false),
  DATABASE_URL: z.string().min(1).optional(),
  SESSION_PEPPER: z.string().min(32, 'SESSION_PEPPER must be at least 32 characters'),
  DATA_ENC_KEY: z.string().optional(),
  CRON_SECRET: z.string().min(16).optional(),
  RAZORPAY_KEY_ID: z.string().optional(),
  RAZORPAY_KEY_SECRET: z.string().optional(),
  RAZORPAY_WEBHOOK_SECRET: z.string().optional(),
  /** 'on' offers UPI and cards at checkout. Without it customers see them as coming soon, even with the keys set. */
  ONLINE_PAYMENTS: z.string().optional(),
  /** 'on' lets Sakhi call an AI model. Without it she makes no AI call: greeting, details, suggestions and ready-made answers. */
  SAKHI_AI: z.string().optional(),
  GOOGLE_CLIENT_ID: z.string().optional(),
  /** 'off': no phone codes; customers sign in with Google. */
  OTP_DRIVER: z.enum(['console', 'msg91', 'whatsapp', 'off']).default('console'),
  /** 'on' shows "Continue with WhatsApp" on the live shop. Without it the live shop offers Google only. */
  PHONE_SIGN_IN: z.string().optional(),
  MSG91_AUTH_KEY: z.string().optional(),
  MSG91_TEMPLATE_ID: z.string().optional(),
  WHATSAPP_TOKEN: z.string().optional(),
  WHATSAPP_PHONE_NUMBER_ID: z.string().optional(),
  WHATSAPP_OTP_TEMPLATE: z.string().optional(),
  SHIPROCKET_EMAIL: z.string().optional(),
  SHIPROCKET_PASSWORD: z.string().optional(),
  DELHIVERY_API_TOKEN: z.string().optional(),
  RESEND_API_KEY: z.string().optional(),
  MAIL_FROM: z.string().default('Sopanam Drapes <hi@sopanamdrapes.com>'),
  STORAGE_DRIVER: z.enum(['local', 'supabase']).default('local'),
  SUPABASE_URL: z.string().url().optional().or(z.literal('')),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional(),
  SUPABASE_BUCKET: z.string().default('product-images'),
  ADMIN_IP_ALLOWLIST: csv.default([]),
  /** Saffron Labs sign-ins that may record wallet recharges and set AI photo prices. Empty: store owners may. */
  WALLET_ADMIN_EMAILS: csv.default([]),
  /** Shared secret the Saffron Labs console sends (Authorization: Bearer ...) to read the wallet and record recharges. Unset: the console API is off. */
  WALLET_OPS_KEY: z.string().min(32, 'WALLET_OPS_KEY must be at least 32 characters').optional(),
});

type Env = z.infer<typeof schema>;

let cached: Env | undefined;

/** Validates once, throws a readable error listing every bad variable. */
export function env(): Env {
  if (cached) return cached;
  const raw = Object.fromEntries(Object.entries(process.env).filter(([, v]) => v !== '' && v !== undefined));
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Invalid environment configuration:\n${lines}`);
  }
  const e = parsed.data;
  if (e.NODE_ENV === 'production') {
    const missing: string[] = [];
    if (!e.DATABASE_URL) missing.push('DATABASE_URL');
    if (!e.DATA_ENC_KEY) missing.push('DATA_ENC_KEY');
    if (!e.CRON_SECRET) missing.push('CRON_SECRET');
    // Online payment is optional (cash on delivery only until Razorpay is ready), but never half set up.
    const rz = [e.RAZORPAY_KEY_ID, e.RAZORPAY_KEY_SECRET, e.RAZORPAY_WEBHOOK_SECRET].filter(Boolean).length;
    if (rz > 0 && rz < 3) missing.push('RAZORPAY_* (set all three, or none)');
    if (e.OTP_DRIVER === 'console') missing.push('OTP_DRIVER (console is dev-only; use off for Google sign-in only)');
    if (!e.TRUST_PROXY) missing.push('TRUST_PROXY=1 (needed behind Vercel so rate limits see the real client IP)');
    if (e.STORAGE_DRIVER !== 'supabase' || !e.SUPABASE_URL || !e.SUPABASE_SERVICE_ROLE_KEY) missing.push('STORAGE_DRIVER=supabase + SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY (server disk is not permanent)');
    if (e.SESSION_PEPPER.startsWith('change-me')) missing.push('SESSION_PEPPER (still the example value)');
    if (!e.APP_ORIGIN.startsWith('https://')) missing.push('APP_ORIGIN (must be https in production)');
    if (missing.length) throw new Error(`Production configuration incomplete: ${missing.join(', ')}`);
  }
  cached = e;
  return e;
}

/** Whether to offer online payment: the owner has switched it on and a full set of real-looking keys is there.
 *  Webhooks and refunds don't ask this, so payments already made are still settled and refunded while it is off. */
export function onlinePaymentsReady(): boolean {
  const e = env();
  if (e.ONLINE_PAYMENTS !== 'on') return false;
  return /^rzp_(test|live)_/.test(e.RAZORPAY_KEY_ID ?? '') && !!e.RAZORPAY_KEY_SECRET && !!e.RAZORPAY_WEBHOOK_SECRET;
}

/** Whether Sakhi may call an AI model. Off unless the owner switches it on, even when a model key is set. */
export function sakhiAiOn(): boolean {
  return env().SAKHI_AI === 'on';
}

/** Whether to offer phone sign-in: the owner has switched it on and a code can really be sent. The console driver only counts on a developer's machine. */
export function otpReady(): boolean {
  const e = env();
  if (e.NODE_ENV === 'production' && e.PHONE_SIGN_IN !== 'on') return false;
  if (e.OTP_DRIVER === 'msg91') return !!e.MSG91_AUTH_KEY && !!e.MSG91_TEMPLATE_ID;
  if (e.OTP_DRIVER === 'whatsapp') return !!e.WHATSAPP_TOKEN && !!e.WHATSAPP_PHONE_NUMBER_ID && !!e.WHATSAPP_OTP_TEMPLATE;
  return e.OTP_DRIVER === 'console' && e.NODE_ENV !== 'production';
}

export function resetEnvCache() {
  cached = undefined;
}

import { z } from 'zod';
import { route } from '@/lib/http';
import { recordLead } from '@/services/analytics';

const body = z.object({
  name: z.string().trim().max(80).default(''), phone: z.string().regex(/^[6-9]\d{9}$/),
  via: z.string().max(24).default('hold'), vid: z.string().regex(/^[a-z0-9]{12,40}$/).optional(),
  converted: z.boolean().optional(), valuePaise: z.number().int().min(0).max(100_000_000).optional(),
}).strict();

export const POST = route({ body, limit: { name: 'lead', max: 20, windowSec: 600 } }, async ({ db, body }) => {
  // Anyone can post here, so a sale is never taken from the browser: recordLead looks it up in the orders.
  const { converted: _c, valuePaise: _v, ...lead } = body;
  await recordLead(db, lead);
  return { ok: true };
});

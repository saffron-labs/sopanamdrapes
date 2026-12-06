import { z } from 'zod';
import { route } from '@/lib/http';
import { recordTrack, TRACK_TYPES } from '@/services/analytics';

const id = z.string().regex(/^[a-z0-9]{12,40}$/);
const body = z.object({
  sid: id, vid: id, type: z.enum(TRACK_TYPES),
  path: z.string().max(200), ref: z.string().max(120).optional(), utm: z.string().max(60).optional(),
  pid: z.string().max(40).optional(), label: z.string().max(80).optional(),
  valuePaise: z.number().int().min(0).max(100_000_000).optional(),
  isNew: z.boolean().optional(), device: z.enum(['mobile', 'tablet', 'desktop']).optional(),
}).strict();

export const POST = route({ body, limit: { name: 'track', max: 240, windowSec: 60 } }, async ({ db, body, ua }) => {
  await recordTrack(db, body, ua);
  return { ok: true };
});

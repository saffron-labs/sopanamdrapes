import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs/promises';
import { eq } from 'drizzle-orm';
import { sarees } from '@/db/schema';
import type { AdminCtx } from '@/lib/audit';
import { saveProduct } from '@/services/admin-catalog';
import { getPublicCatalogue } from '@/services/catalogue';
import { saveStylingLook } from '@/services/styling-looks';
import { LOCAL_DIR } from '@/services/storage';
import { freshDb } from './helpers';

const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1, 1]);
const ctx = (): AdminCtx => ({ id: '00000000-0000-0000-0000-000000000001', email: 'a@b.test', role: 'manager', ip: '1.1.1.1', ua: 't' });
const files: string[] = [];

beforeEach(async () => { await freshDb(); });
afterEach(async () => { for (const u of files.splice(0)) await fs.rm(`${LOCAL_DIR}/${u.replace('/media/', '')}`, { force: true }); });

async function setup() {
  const d = await freshDb();
  const sid = await saveProduct(d, ctx(), 'saree', { name: 'Test saree', mrpRupees: 5000, stock: 2, status: 'active' });
  const ear = await saveProduct(d, ctx(), 'ornament', { name: 'Jhumka', slot: 'earrings', mrpRupees: 800, stock: 2, status: 'active' });
  const ear2 = await saveProduct(d, ctx(), 'ornament', { name: 'Stud', slot: 'earrings', mrpRupees: 500, stock: 2, status: 'active' });
  const neck = await saveProduct(d, ctx(), 'ornament', { name: 'Choker', slot: 'necklace', mrpRupees: 2500, stock: 2, status: 'draft' });
  return { d, sid, ear, ear2, neck };
}
const looksOf = async (d: Awaited<ReturnType<typeof freshDb>>, id: string) => (await d.select().from(sarees).where(eq(sarees.id, id)))[0]!.stylingLooks;

describe('styling room looks', () => {
  it('saves a photo and accessories, and keeps the photo when only accessories change', async () => {
    const { d, sid, ear } = await setup();
    await saveStylingLook(d, ctx(), sid, 'light', { ornaments: [ear], photo: jpg });
    const first = (await looksOf(d, sid)).light!;
    files.push(first.photo!);
    expect(first.ornaments).toEqual([ear]);
    await saveStylingLook(d, ctx(), sid, 'light', { ornaments: [] });
    expect((await looksOf(d, sid)).light).toEqual({ photo: first.photo, ornaments: [] });
  });

  it('rejects two accessories of one type and unknown ids', async () => {
    const { d, sid, ear, ear2 } = await setup();
    await expect(saveStylingLook(d, ctx(), sid, 'default', { ornaments: [ear, ear2] })).rejects.toThrow(/one accessory of each type/);
    await expect(saveStylingLook(d, ctx(), sid, 'default', { ornaments: ['OR99999'] })).rejects.toThrow(/does not exist/);
  });

  it('removes a look that has nothing left, and the public catalogue hides inactive accessories', async () => {
    const { d, sid, ear, neck } = await setup();
    await saveStylingLook(d, ctx(), sid, 'bridal', { ornaments: [ear, neck] });
    const pub = await getPublicCatalogue(d);
    expect(pub.styleLooks[sid]?.bridal?.ornaments).toEqual([ear]);
    await saveStylingLook(d, ctx(), sid, 'bridal', { ornaments: [], removePhoto: true });
    expect(await looksOf(d, sid)).toEqual({});
    expect((await getPublicCatalogue(d)).styleLooks[sid]).toBeUndefined();
  });
});

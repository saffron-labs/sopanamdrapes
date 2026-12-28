import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs/promises';
import { eq } from 'drizzle-orm';
import { sarees, stockMovements } from '@/db/schema';
import type { AdminCtx } from '@/lib/audit';
import { baseOf, groupPhotos, nameFromFile, parseCsv, viewFromName } from '@/lib/intake-grouping';
import { saveProduct } from '@/services/admin-catalog';
import {
  addIntakePhoto, archiveDrafts, autofillSaree, bulkSetDetails, createIntakeDraft, draftsSheetCsv, importPriceStockCsv, publishDrafts, saveIntakeRows,
  setPhotoView, setVisionClient,
} from '@/services/bulk-intake';
import { getPublicCatalogue } from '@/services/catalogue';
import { LOCAL_DIR } from '@/services/storage';
import { freshDb } from './helpers';

const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1, 1]);
const ctx = (role: AdminCtx['role'] = 'manager'): AdminCtx => ({ id: '00000000-0000-0000-0000-000000000001', email: 'a@b.test', role, ip: '1.1.1.1', ua: 't' });
const f = (path: string) => ({ path, size: 1 });
const created: string[] = [];
const get = async (d: Awaited<ReturnType<typeof freshDb>>, id: string) => (await d.select().from(sarees).where(eq(sarees.id, id)))[0]!;

beforeEach(async () => { await freshDb(); setVisionClient(undefined); });
afterEach(async () => { setVisionClient(undefined); for (const u of created.splice(0)) await fs.rm(`${LOCAL_DIR}/${u.replace('/media/', '')}`, { force: true }); });

async function photo(d: Awaited<ReturnType<typeof freshDb>>, id: string, view: Parameters<typeof addIntakePhoto>[4]) {
  const url = await addIntakePhoto(d, ctx(), id, jpg, view); created.push(url); return url;
}

describe('one photo per saree: name from the file', () => {
  it('turns the file name into a saree name', () => {
    expect(nameFromFile('maroon_banarasi-silk.jpg')).toBe('Maroon Banarasi Silk');
    expect(nameFromFile('Kanchi Pattu (2).JPG')).toBe('Kanchi Pattu');
    expect(nameFromFile('GREEN KASAVU.jpeg')).toBe('Green Kasavu');
    expect(nameFromFile('Rose-Organza with Zari.png')).toBe('Rose Organza with Zari');
    expect(nameFromFile('folder/Navy Chiffon.webp')).toBe('Navy Chiffon');
  });
  it('gives no name for camera and WhatsApp file names', () => {
    for (const n of ['IMG_2034.jpg', 'IMG-20261220-WA0003.jpg', 'WhatsApp Image 2026-12-20 at 10.30.12.jpeg', 'DSC0001.JPG', 'PXL_20261201_101010.jpg', '12345.jpg']) expect(nameFromFile(n)).toBe('');
  });
});

describe('grouping dropped photos', () => {
  it('reads the view from the filename', () => {
    expect(viewFromName('maroon-banarasi_back.jpg')).toBe('back');
    expect(viewFromName('Maroon Banarasi Close-up.JPG')).toBe('close');
    expect(viewFromName('emerald pallu 2.png')).toBe('pallu');
    expect(viewFromName('emerald-weave.webp')).toBe('detail');
    expect(viewFromName('emerald-front.jpg')).toBe('model');
    expect(viewFromName('backwater-blue.jpg')).toBeNull(); // whole words only
    expect(baseOf('Maroon_Banarasi-back 2.jpg')).toBe('maroon banarasi');
  });

  it('makes one saree per folder, per shared filename, and per camera photo', () => {
    const g = groupPhotos([
      f('drop/Maroon Banarasi/1.jpg'), f('drop/Maroon Banarasi/back.jpg'), f('drop/Maroon Banarasi/pallu.jpg'),
      f('drop/emerald-kanjivaram-1.jpg'), f('drop/emerald-kanjivaram-back.jpg'), f('drop/emerald-kanjivaram-weave.jpg'),
      f('drop/IMG_2034.jpg'), f('drop/IMG_2035.jpg'), f('drop/notes.txt'), f('__MACOSX/drop/._x.jpg'),
    ]);
    expect(g.map((x) => x.title)).toEqual(['Emerald Kanjivaram', '', '', 'Maroon Banarasi']);
    const maroon = g.find((x) => x.title === 'Maroon Banarasi')!;
    expect(maroon.photos.map((p) => p.view)).toEqual([null, 'back', 'pallu']);
    expect(g[0]!.photos.map((p) => p.view)).toEqual([null, 'back', 'detail']);
  });

  it('treats a single dropped folder as the drop, not as one saree', () => {
    const g = groupPhotos([f('New stock/rose-organza.jpg'), f('New stock/rose-organza-back.jpg'), f('New stock/mustard-cotton.jpg')]);
    expect(g.map((x) => x.title).sort()).toEqual(['Mustard Cotton', 'Rose Organza']);
  });

  it('takes one dropped folder of camera photos as one saree', () => {
    const g = groupPhotos([f('Rose Organza/IMG_1.jpg'), f('Rose Organza/IMG_2.jpg'), f('Rose Organza/IMG_3-back.jpg')]);
    expect(g).toHaveLength(1);
    expect(g[0]!.title).toBe('Rose Organza');
    expect(g[0]!.photos.map((p) => p.view)).toEqual([null, null, 'back']);
  });

  it('keeps one photo per view; a second "back" becomes an extra', () => {
    const [g] = groupPhotos([f('a/back.jpg'), f('a/back 2.jpg'), f('b/x.jpg')]);
    expect(g!.photos.map((p) => p.view)).toEqual(['back', null]);
  });

  it('parses CSV with quotes and BOM', () => {
    expect(parseCsv('﻿File,MRP\n"Maroon, Banarasi","8,999"\r\nx,1\n')).toEqual([['File', 'MRP'], ['Maroon, Banarasi', '8,999'], ['x', '1']]);
  });
});

describe('drafts, views and publishing', () => {
  it('creates a hidden draft without a price that the store never shows', async () => {
    const d = await freshDb();
    await expect(createIntakeDraft(d, ctx('staff'), { title: 'X', batch: 'b1' })).rejects.toThrow();
    const id = await createIntakeDraft(d, ctx(), { title: 'Maroon Banarasi', source: 'Maroon Banarasi', batch: 'b1' });
    const r = await get(d, id);
    expect(r).toMatchObject({ status: 'draft', mrpPaise: 0, name: 'Maroon Banarasi', intake: { batch: 'b1', ai: 'pending', nameFromFile: true } });
    expect((await getPublicCatalogue(d)).sarees.find((s) => s.id === id)).toBeUndefined();
    // the database itself refuses a live saree without a price
    await expect(d.update(sarees).set({ status: 'active' }).where(eq(sarees.id, id))).rejects.toThrow();
  });

  it('puts photos in view slots, replaces a slot, and keeps the full view first', async () => {
    const d = await freshDb();
    const id = await createIntakeDraft(d, ctx(), { title: '', batch: 'b1' });
    const back = await photo(d, id, 'back');
    const extra = await photo(d, id, null);
    let r = await get(d, id);
    expect(r.images).toEqual([extra, back]); // with no full view chosen, the first unplaced photo leads
    const model = await photo(d, id, 'model');
    r = await get(d, id);
    expect(r.images).toEqual([model, back, extra]);
    expect(r.views).toEqual({ model, back });
    const back2 = await photo(d, id, 'back');
    r = await get(d, id);
    expect(r.views.back).toBe(back2);
    expect(r.images).not.toContain(back);
    await setPhotoView(d, ctx(), id, extra, 'pallu');
    await setPhotoView(d, ctx(), id, model, 'remove');
    r = await get(d, id);
    expect(r.views).toEqual({ back: back2, pallu: extra });
    expect(r.images).toEqual([back2, extra]);
  });

  it('AI fills only empty fields and sorts unknown photos into empty slots', async () => {
    const d = await freshDb();
    const id = await createIntakeDraft(d, ctx(), { title: 'Img Name', source: 'maroon.jpg', batch: 'b1' });
    const a = await photo(d, id, null); const b = await photo(d, id, null); const c = await photo(d, id, 'back');
    await d.update(sarees).set({ fabric: 'Typed by admin' }).where(eq(sarees.id, id));
    let prompt = '';
    setVisionClient(async (p, imgs) => {
      prompt = p; expect(imgs).toHaveLength(3); expect(imgs[0]!.url).toMatch(/^data:image\/jpeg;base64,/);
      return 'Here you go: ' + JSON.stringify({ name: 'Banarasi Silk Saree', colour: 'Royal Maroon', fabric: 'Banarasi Silk', description: 'A rich maroon drape.', highlights: ['Gold zari border'], blouseType: 'unstitched', worlds: ['bridal', 'moon'], tags: ['Wedding'], views: { 1: 'pallu', 2: 'close', 3: 'model' } });
    });
    const out = await autofillSaree(d, ctx(), id);
    const r = await get(d, id);
    expect(prompt).toContain('maroon.jpg');
    expect(r).toMatchObject({ name: 'Banarasi Silk Saree', colour: 'Royal Maroon', fabric: 'Typed by admin', worlds: ['bridal'], tags: ['Wedding'], intake: { ai: 'done', nameFromFile: false } });
    // c was placed by its filename as "back"; the AI's "close" for it is ignored
    expect(r.views).toEqual({ back: c, pallu: a, model: b });
    expect(r.images[0]).toBe(b);
    expect(out.filled).toContain('views');
    // a second run changes nothing the admin or the first run set
    await d.update(sarees).set({ name: 'Admin name', intake: { ...r.intake, nameFromFile: false } }).where(eq(sarees.id, id));
    await autofillSaree(d, ctx(), id);
    expect((await get(d, id)).name).toBe('Admin name');
  });

  it('records an AI failure on the draft and tells the admin', async () => {
    const d = await freshDb();
    const id = await createIntakeDraft(d, ctx(), { title: '', batch: 'b1' });
    await expect(autofillSaree(d, ctx(), id)).rejects.toThrow(/not set up/);
    await photo(d, id, null);
    setVisionClient(async () => 'not json at all');
    await expect(autofillSaree(d, ctx(), id)).rejects.toThrow(/AI auto-fill failed/);
    expect((await get(d, id)).intake.ai).toBe('failed');
  });

  it('publishes only drafts with price, stock, photo and name, with stock in the ledger', async () => {
    const d = await freshDb();
    const ready = await createIntakeDraft(d, ctx(), { title: 'Rose Organza', batch: 'b1' });
    const noPrice = await createIntakeDraft(d, ctx(), { title: '', batch: 'b1' });
    const weave = await photo(d, ready, 'detail'); const main = await photo(d, ready, null);
    await saveIntakeRows(d, ctx(), [{ id: ready, mrpRupees: 4499, discountPercent: 10, stock: 6 }, { id: noPrice, stock: 2 }]);
    const r = await publishDrafts(d, ctx(), [ready, noPrice]);
    expect(r.published).toEqual([ready]);
    expect(r.blocked).toEqual([{ id: noPrice, problems: ['add a price', 'add a photo', 'give it a name'] }]);
    const live = await get(d, ready);
    expect(live).toMatchObject({ status: 'active', mrpPaise: 449900, stock: 6 });
    expect(live.views).toEqual({ model: main, detail: weave }); // never the weave photo twice
    expect(live.images).toEqual([main, weave]);
    const moves = await d.select().from(stockMovements).where(eq(stockMovements.productId, ready));
    expect(moves).toMatchObject([{ delta: 6, reason: 'initial' }]);
    const pub = (await getPublicCatalogue(d)).sarees.find((s) => s.id === ready)!;
    expect(pub.views).toEqual(live.views);
    expect(await archiveDrafts(d, ctx(), [noPrice, ready])).toBe(1);
  });

  it('imports prices and stock from a sheet matched by code, file or name', async () => {
    const d = await freshDb();
    const a = await createIntakeDraft(d, ctx(), { title: 'Maroon Banarasi', source: 'Maroon Banarasi', batch: 'b1' });
    const b = await createIntakeDraft(d, ctx(), { title: '', source: 'IMG_2034.jpg', batch: 'b1' });
    const csv = `File,MRP (₹),Discount %,Stock\nmaroon banarasi,"₹8,999",10,12\nIMG_2034.JPG,2499,,3\nUnknown saree,100,,1\n${a},abc,,\n`;
    const r = await importPriceStockCsv(d, ctx(), csv.replace(`${a},abc`, 'maroon banarasi,abc'));
    expect(r.updated).toBe(2);
    expect(r.unmatched).toEqual(['Unknown saree']);
    expect(r.errors).toEqual(['maroon banarasi: not a number']);
    expect(await get(d, a)).toMatchObject({ mrpPaise: 899900, discountPercent: 10, stock: 12 });
    expect(await get(d, b)).toMatchObject({ mrpPaise: 249900, stock: 3 });
    await expect(importPriceStockCsv(d, ctx(), 'Name,Size\nred,1')).rejects.toThrow(/MRP, Stock, Discount/);
  });

  it('removing a photo in the full editor also clears its view', async () => {
    const d = await freshDb();
    const id = await createIntakeDraft(d, ctx(), { title: 'Rose Organza', batch: 'b1' });
    const m = await photo(d, id, 'model'); const bk = await photo(d, id, 'back');
    await saveProduct(d, ctx(), 'saree', { name: 'Rose Organza', mrpRupees: 4499, stock: 0, images: [bk] }, id);
    const r = await get(d, id);
    expect(r.views).toEqual({ back: bk });
    expect(r.images).toEqual([bk]);
    expect(r.images).not.toContain(m);
  });

  it('drafts from the one-photo drop wait without an AI badge', async () => {
    const d = await freshDb();
    const id = await createIntakeDraft(d, ctx(), { title: 'Maroon Banarasi', source: 'Maroon_Banarasi.jpg', batch: 'b2', ai: false });
    expect((await get(d, id)).intake).toEqual({ batch: 'b2', source: 'Maroon_Banarasi.jpg', nameFromFile: true });
  });

  it('sets fabric, colour, occasion, blouse and price on ticked drafts at once', async () => {
    const d = await freshDb();
    const a = await createIntakeDraft(d, ctx(), { title: 'Saree A', batch: 'b1' });
    const b = await createIntakeDraft(d, ctx(), { title: 'Saree B', batch: 'b1' });
    const c = await createIntakeDraft(d, ctx(), { title: 'Saree C', batch: 'b1' });
    await saveIntakeRows(d, ctx(), [{ id: a, worlds: ['bridal'], colour: 'Red' }]);
    await expect(bulkSetDetails(d, ctx(), [a, b], {})).rejects.toThrow(/at least one/);
    await expect(bulkSetDetails(d, ctx(), [], { fabric: 'x' })).rejects.toThrow(/Tick/);
    expect(await bulkSetDetails(d, ctx(), [a, b], { fabric: 'Kanjivaram silk', colour: '', addWorld: 'festive', blouseType: 'stitched', mrpRupees: 9999, stock: 2 })).toBe(2);
    expect(await get(d, a)).toMatchObject({ fabric: 'Kanjivaram silk', colour: 'Red', worlds: ['bridal', 'festive'], blouseType: 'stitched', mrpPaise: 999900, stock: 2 });
    expect(await get(d, b)).toMatchObject({ fabric: 'Kanjivaram silk', colour: '', worlds: ['festive'], mrpPaise: 999900, stock: 2 });
    expect(await get(d, c)).toMatchObject({ fabric: '', mrpPaise: 0 });
    const moves = await d.select().from(stockMovements).where(eq(stockMovements.productId, a));
    expect(moves).toMatchObject([{ delta: 2, reason: 'initial' }]);
    // pages picked in the drop-down replace what was there
    await bulkSetDetails(d, ctx(), [a, c], { worlds: ['bridal', 'everyday'] });
    expect((await get(d, a)).worlds).toEqual(['bridal', 'everyday']);
    expect((await get(d, c)).worlds).toEqual(['bridal', 'everyday']);
    await saveIntakeRows(d, ctx(), [{ id: c, worlds: [] }]);
    expect((await get(d, c)).worlds).toEqual([]);
  });

  it('fills details from a sheet and exports the drafts as a sheet to fill', async () => {
    const d = await freshDb();
    const a = await createIntakeDraft(d, ctx(), { title: 'Maroon Banarasi', source: 'Maroon_Banarasi.jpg', batch: 'b1', ai: false });
    const b = await createIntakeDraft(d, ctx(), { title: '', source: 'IMG_2034.jpg', batch: 'b1', ai: false });
    const out = await draftsSheetCsv(d, ctx());
    expect(out.split('\r\n')[0]).toBe('Code,File,Name,Colour,Fabric,Occasion,Festival,Blouse,MRP,Discount,Stock,Description');
    expect(out).toContain(`${b},IMG_2034.jpg,,`);
    const csv = 'File,Name,Fabric,Colour,Occasion,Blouse,MRP,Stock\n' +
      'Maroon_Banarasi.jpg,,Banarasi silk,Maroon,"Bridal, festive",Unstitched,8999,3\n' +
      'img_2034.jpg,Green Kanchi Pattu,Kanjivaram silk,Green,party,no blouse,,\n';
    const r = await importPriceStockCsv(d, ctx(), csv);
    expect(r.updated).toBe(2);
    expect(r.errors).toEqual([`img_2034.jpg: occasion "party" is not one of bridal, festive, occasions, everyday`]);
    expect(await get(d, a)).toMatchObject({ name: 'Maroon Banarasi', fabric: 'Banarasi silk', colour: 'Maroon', worlds: ['bridal', 'festive'], mrpPaise: 899900, stock: 3 });
    expect(await get(d, b)).toMatchObject({ name: 'Green Kanchi Pattu', fabric: 'Kanjivaram silk', blouseType: 'none', mrpPaise: 0 });
    // details alone are enough for a sheet
    expect((await importPriceStockCsv(d, ctx(), `Code,Colour\n${a},Wine`)).updated).toBe(1);
  });

  it('tags festivals from the list, Set on ticked and a sheet, and moves old Celebrations sarees to Festive', async () => {
    const d = await freshDb();
    const a = await createIntakeDraft(d, ctx(), { title: 'Kasavu A', batch: 'b1', ai: false });
    const b = await createIntakeDraft(d, ctx(), { title: 'Silk B', batch: 'b1', ai: false });
    await d.update(sarees).set({ worlds: ['celebrations', 'bridal'], tags: ['Peacock', 'onam'] }).where(eq(sarees.id, b));
    // a festival replaces the old festival tags, keeps the other tags, and puts the saree on Festive
    await saveIntakeRows(d, ctx(), [{ id: a, festivals: ['Onam', 'Vishu'] }]);
    expect(await get(d, a)).toMatchObject({ tags: ['Onam', 'Vishu'], worlds: ['festive'] });
    await saveIntakeRows(d, ctx(), [{ id: b, festivals: ['Deepavali'] }]);
    expect(await get(d, b)).toMatchObject({ tags: ['Peacock', 'Deepavali'], worlds: ['festive', 'bridal'] });
    await bulkSetDetails(d, ctx(), [a, b], { festivals: ['Pongal'] });
    expect((await get(d, a)).tags).toEqual(['Pongal']);
    expect((await get(d, b)).tags).toEqual(['Peacock', 'Pongal']);
    const r = await importPriceStockCsv(d, ctx(), `Code,Festival,Occasion\n${a},"onam; Diwali",celebrations\n${b},Holi,\n`);
    expect(r.errors).toEqual([`${b}: festival "Holi" is not one of Onam, Vishu, Deepavali, Pongal, Christmas, Perunnal`]);
    expect(await get(d, a)).toMatchObject({ tags: ['Onam', 'Deepavali'], worlds: ['festive'] });
    expect(await draftsSheetCsv(d, ctx())).toContain(`${a},Kasavu A,Kasavu A,,,festive,"Onam, Deepavali",`);
  });
});

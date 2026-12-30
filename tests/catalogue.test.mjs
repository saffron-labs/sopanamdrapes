// The storefront must show what the owner has in the admin. Runs with plain Node (npm test), no packages needed.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as c from '../src/data/catalog.js';
import { lookTotals } from '../src/lib/looks.js';

const saree = (id, x = {}) => ({
  id, name: `Saree ${id}`, colour: 'Red', fabric: 'Kanjivaram silk', description: '', highlights: [], blouseType: 'unstitched', worlds: ['bridal'], tags: [],
  images: [`https://cdn.test/${id}.jpg`], views: { model: `https://cdn.test/${id}.jpg` }, specs: {}, mrpPaise: 300000, pricePaise: 300000, discountPercent: 0,
  festive: false, inStock: true, lowStock: false, left: null, ...x,
});
const orn = (id, slot, x = {}) => ({
  id, slot, name: `Piece ${id}`, description: '', highlights: [], material: '', images: ['/images/x.png'], specs: {}, mrpPaise: 100000, pricePaise: 100000,
  discountPercent: 0, festive: false, inStock: true, lowStock: false, left: null, ...x,
});
const api = () => ({
  sarees: [
    saree('SA00018', { colour: 'Black' }),
    saree('SA00032', { fabric: 'kanchipuram', description: 'Woven in Kanchipuram.', inStock: false }),
    saree('SA00005', { fabric: 'Cotton Handloom', colour: 'Mustard', worlds: ['everyday', 'occasions'], views: {}, images: ['/images/sarees/SA00005.png'], lowStock: true, left: 3 }),
  ],
  ornaments: [orn('OR00001', 'necklace'), orn('OR00004', 'bangles'), orn('OR00050', 'ring', { images: ['https://cdn.test/a.jpg', 'https://cdn.test/b.jpg'], inStock: false })],
  defaultLooks: { SA00018: ['OR00001', 'OR00004'] },
  rules: { bundlePercent: 20, bundleMinPieces: 2, codLimitPaise: 700000 },
  ratings: {},
  sale: null,
});

test('the built-in catalogue has every saree a page is built around', () => {
  assert.equal(c.leadSaree('SA00001', 'bridal').id, 'SA00001');
});

test('the live catalogue replaces the built-in one', () => {
  assert.equal(c.applyLiveCatalogue(api()), true);
  assert.deepEqual(c.SAREES.map((s) => s.id), ['SA00018', 'SA00032', 'SA00005']);
  assert.deepEqual(Object.keys(c.ORN), ['OR00001', 'OR00004', 'OR00050']);
});

test('a page built around a removed saree falls back to one that is on sale', () => {
  assert.equal(c.saree('SA00001'), undefined);
  assert.equal(c.leadSaree('SA00001', 'everyday').id, 'SA00005');
  assert.equal(c.leadSaree('SA00001', 'festive').id, 'SA00018');
});

test('one name per fabric, however it was typed', () => {
  assert.deepEqual(c.SAREES.map((s) => s.fabric), ['Kanjivaram Silk', 'Kanjivaram Silk', 'Cotton Handloom']);
  for (const f of ['Kanchipuram', 'Kancheepuram Silk', 'kanjeevaram', 'Kanjivaram pure silk']) assert.equal(c.fabricName(f), 'Kanjivaram Silk', f);
  assert.equal(c.fabricName('silk'), 'Silk');
  assert.equal(c.fabricName(''), '');
});

test('colours only match a swatch of their own family', () => {
  assert.equal(c.TONE_GROUP.SA00018, undefined); // black is not "Mustard & Rust"
  assert.equal(c.TONE_GROUP.SA00005, 'gold');
});

test('stock: sold out, running low and plenty', () => {
  const [plenty, out, low] = c.SAREES;
  assert.deepEqual([c.soldOut(plenty), c.lowStock(plenty)], [false, false]);
  assert.deepEqual([c.soldOut(out), c.lowStock(out)], [true, false]);
  assert.deepEqual([c.soldOut(low), c.lowStock(low), low.stock], [false, true, 3]);
  assert.equal(c.soldOut(c.ORN.OR00050), true);
});

test('photos: uploads first, bundled files for the first products, never a missing file', () => {
  assert.equal(c.sareeSrc('SA00018'), 'https://cdn.test/SA00018.jpg');
  assert.equal(c.sareeSrc('SA00018', 'back'), 'https://cdn.test/SA00018.jpg');
  assert.equal(c.sareeSrc('SA00005', 'back'), 'img/SA00005-back.jpg');
  assert.deepEqual(c.ornUploads('OR00050'), ['https://cdn.test/a.jpg', 'https://cdn.test/b.jpg']);
  assert.equal(c.ornSrc('OR00001'), 'img/orn/OR00001-s.jpg');
});

test("what the owner typed and the store's look discount are used", () => {
  assert.equal(c.SAREES[1].about, 'Woven in Kanchipuram.');
  assert.equal(c.RULES.codLimitPaise, 700000);
  const t = lookTotals(c.SAREES[0], c.SAREES[0].combo);
  assert.deepEqual([t.sum, t.save, t.total], [2000, 400, 4600]);
});

test('a broken answer leaves the shop as it was', () => {
  const before = c.SAREES.length;
  assert.equal(c.applyLiveCatalogue({ sarees: [], ornaments: [] }), false);
  assert.equal(c.applyLiveCatalogue(null), false);
  assert.equal(c.SAREES.length, before);
});

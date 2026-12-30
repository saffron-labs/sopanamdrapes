// The bag, search and account rules. Runs with plain Node (npm test).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ORN, SAREES } from '../src/data/catalog.js';
import { freshBag } from '../src/lib/bag.js';
import { searchShop } from '../src/lib/search.js';
import { lookKey } from '../src/lib/savedLooks.js';
import { orderAsk } from '../src/components/account/accountData.js';

test('an old bag opens at today’s prices, and what left the shop goes', () => {
  const { bag, gone } = freshBag([
    { sid: 'SA00002', oids: ['OR00003', 'OR00005'], names: ['x', 'y'], total: 1 },
    { sid: 'SA00005', names: ['Jhumka Earrings'], total: 1 },
    { kind: 'orn', oid: 'OR00007', names: ['Old name'], total: 1 },
    { sid: 'SA99999', oids: [], names: [], total: 5 },
    { kind: 'orn', oid: 'OR99999', names: ['Lost ring'], total: 5 },
  ]);
  const pieces = ORN.OR00003.eff + ORN.OR00005.eff;
  assert.deepEqual(bag.map((b) => b.total), [12999 + pieces - Math.round(pieces / 10), 1899 + ORN.OR00007.eff, ORN.OR00007.eff]);
  assert.deepEqual(bag[1].oids, ['OR00007']);
  assert.deepEqual(gone, ['A saree', 'Lost ring']);
  assert.deepEqual(freshBag(null), { bag: [], gone: [] });
});

test('search understands other spellings and everyday words', () => {
  const names = (q, f) => searchShop(q, f).sarees.map((s) => s.id);
  assert.deepEqual(names('kanchipuram'), ['SA00002']);
  assert.deepEqual(names('Benarasi sari'), ['SA00001']);
  assert.ok(names('wedding sarees').includes('SA00002'));
  assert.ok(names('office').includes('SA00005'));
  assert.deepEqual(names('green silk'), ['SA00002']);
  assert.ok(names('diwali').length > 0);
  assert.ok(searchShop('jimikki').ornaments.includes('OR00007'));
  assert.ok(searchShop('payal').ornaments.length === 3);
  assert.equal(names('zzzz').length, 0);
  assert.equal(names('').length, SAREES.length);
});

test('a saved look has the same key as in Sakhi', () => {
  assert.equal(lookKey('SA00002', { ring: 'OR00010', necklace: 'OR00003', bangles: undefined }), 'SA00002:OR00003,OR00010');
});

test('cancel shows before shipping, return only inside the return window', () => {
  const at = (days) => new Date(Date.now() - days * 86400000);
  assert.equal(orderAsk({ serverId: 'x', status: 'placed' }, 7), 'cancel');
  assert.equal(orderAsk({ serverId: 'x', status: 'shipped' }, 7), null);
  assert.equal(orderAsk({ serverId: 'x', status: 'delivered', deliveredAt: at(3) }, 7), 'return');
  assert.equal(orderAsk({ serverId: 'x', status: 'delivered', deliveredAt: at(8) }, 7), null);
  assert.equal(orderAsk({ status: 'placed' }, 7), null);
});

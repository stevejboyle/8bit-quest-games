// SPOILERS: plays The Conspiratorium over and over by itself, in both orders, poking at everything, and getting hurt.
import test from 'node:test';
import assert from 'node:assert/strict';
import { run } from './clerk.mjs';

const played = async (seed, options) => { const o = await run(seed, options); assert.ok(o.ok, `${o.err?.message} (seed ${seed}, in ${o.where})\n${o.log.slice(-8).join('\n')}`); return o; };

test('Area 52 and the Moon can be done in either order, and the phone answered in any', async () => {
  for (const [seed, first, ...endings] of [[2, 'area', 'wake'], [3, 'moon', 'call'], [4, 'moon', 'car', 'wake'], [5, 'area', 'call', 'car', 'wake']]) await played(seed, { first, endings, extras: endings.includes('car') });
});

test('looking at everything on the way, in any order, never leaves the hero stuck', async () => {
  for (const seed of [21, 22, 23]) await played(seed, { wander: 200, extras: true, endings: ['call'], first: seed % 2 ? 'area' : 'moon' });
});

test('it can be finished without help, falls and all', async () => {
  for (const seed of [31, 34, 45]) { const o = await played(seed, { refill: false, extras: seed % 2 === 0 }); assert.ok(o.falls.length); }
});

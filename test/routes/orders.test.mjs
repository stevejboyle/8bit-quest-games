// SPOILERS. Dwell Time played from start to finish by buttons alone, on the real engine: the dungeons in every order,
// every place to jump to, and the block puzzle on the Perimeter.
// The hearts are kept full, because this is about ways through, not about how hard the fights are.
import test from 'node:test';
import assert from 'node:assert/strict';
import { played, copy, files } from './helpers.mjs';
import { play } from '8bit-quest-engine/test/play/harness.mjs';

const DUNGEONS = ['post', 'home', 'count'], NAMES = { post: 'Postmark', home: 'Shepherd', count: 'Ledger' };
const orders = DUNGEONS.flatMap((a) => DUNGEONS.filter((b) => b !== a).map((b) => [a, b, DUNGEONS.find((c) => c !== a && c !== b)]));

for (const order of orders) {
  test(`${order.map((d) => NAMES[d]).join(', then ')}: every chapter follows, Monday opens after the third, and the story ends`, async () => {
    const o = await played(7, { order }), at = o.frames;
    order.forEach((d, i) => assert.equal(at[`${d}_done`].chapter, i + 2));
    const steps = [...order.map((d) => `${d}_done`), 'core_open', 'monday_down', 'core_done'].map((k) => at[k].step);
    assert.deepEqual(steps, steps.toSorted((a, b) => a - b));
    assert.ok(at.core_done.evidence >= 7);
    assert.equal(o.C.falls, 0);
  });
}

// A real game is in the browser all along. Jumping about must leave it alone.
test('every place to jump to can be picked by buttons, stands clear, plays on to the end, and leaves the real save as it was', async (all) => {
  const real = await played(3, { until: (t, V) => V('post_done') && t.free });
  const save = copy(real.t.slot.read());
  assert.ok(save.vars.post_done);
  const { game } = await play({ files, record: false });
  for (const [i, jump] of game.jumps.entries()) {
    await all.test(jump.label, async () => {
      const o = await played(7, { jump: i, save }), { room, at, state } = o.jumped, to = jump.at();
      assert.deepEqual([room, ...at], [game.maps[to.map].rooms[to.ry || 0][to.rx || 0], to.x, to.y]);
      assert.equal(state.test, true);
      assert.ok(o.t.ended);
      assert.deepEqual(o.t.slot.read(), save);
    });
  }
});

test('the loose rock on the Perimeter: a push too short, walking away, and every side it can be pushed from', async () => {
  const o = await played(7, { until: (t, V) => V('chapter') === 2 && t.free && t.game.spots[t.w.room.id].map === 'wire' }), { t, hand: h } = o;
  const rock = () => t.w.actors.find((a) => a.type === 'block'), stairs = () => t.w.actors.some((a) => a.type === 'stairs');
  const lean = async (dir, steps) => { h.only(dir); for (let i = 0; i < steps && t.w.room.id === 'rampart'; i++) await t.step(); h.only(null); };
  await h.clear('rampart');
  // Barely leant on, it stays put, and so does the secret.
  await h.at('rampart', 8, 8); await h.square(8, 8); await lean('down', 3);
  assert.deepEqual([rock().y / 16, stairs()], [9, false]);
  await h.room('gatehouse'); await h.at('rampart', 8, 8); await h.square(8, 8);
  assert.deepEqual([rock().y / 16, stairs()], [9, false]);
  await lean('down', 30); await h.step(20);
  assert.deepEqual([rock().y / 16, stairs()], [10, true]);
  // Walk on to the stairs, off them if need be, and down.
  for (let i = 0; i < 6 && t.w.room.id === 'rampart'; i++) { await lean(i % 2 ? 'up' : 'down', 20); await h.step(4); }
  await h.settle();
  assert.equal(t.w.room.id, 'nook_d');
  await h.use('nook_d', 7, 5);
  assert.equal(t.w.state.items.strongwall, 1);
  // The way out comes up below the rock, which is back in its place. It moves again from every side.
  for (const [x, y, dir] of [[8, 10, 'up'], [7, 9, 'right'], [9, 9, 'left']]) {
    await h.room('rampart'); await h.settle();
    assert.equal(rock().y / 16, 9);
    assert.ok(h.plan((n) => n.room === 'gatehouse'), 'there is a way out');
    await h.at('rampart', x, y); await h.square(x, y); await lean(dir, 45); await h.settle();
    if (t.w.room.id !== 'nook_d') await h.room('nook_d');
  }
  assert.equal(t.w.state.items.strongwall, 1);
  await h.goOn(); assert.ok(t.ended);
});

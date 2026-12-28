// What the played-through tests share: saving and closing the page by hand, and plain copies of what the hero has.
import assert from 'node:assert/strict';
import { run } from './player.mjs';

export { run, files } from './player.mjs';
export const copy = (v) => JSON.parse(JSON.stringify(v));

// A played game that has to have worked, with what went wrong if it didn't.
export async function played(seed, options) {
  const o = await run(seed, options);
  if (!o.ok) { o.err.message += ` (seed ${seed}, in ${o.where?.room} ${o.where?.at})\n${o.log.slice(-8).join('\n')}`; throw o.err; }
  return o;
}
// Saves on the pause screen, and gives back a copy of the save.
export async function pauseAndSave(o) {
  const { t, hand } = o;
  await hand.settle(); await hand.tap('start', 3);
  assert.equal(t.top.page, 'items');
  await hand.tap('a', 2); assert.equal(t.top.note, 'Saved');
  const save = copy(t.slot.read());
  await hand.tap('start', 3);
  return save;
}
// Closes the page, opens it again and picks Continue.
export async function closeAndContinue(o) { await o.hand.reload(); await o.hand.settle(); }
// What must not change behind the hero's back.
export const belongings = (s) => { const { frames, hp, at, ...rest } = copy(s); return rest; };
export const inWire = (t) => t.free && t.game.spots[t.w.room.id].map === 'wire';
export const nothingLeft = (o) => assert.equal(o.t.w?.state.countdown, undefined, 'no countdown left behind');
// Carries on until the very step on which something is so.
export async function watch(o, test) {
  const enough = new Error('enough');
  o.each = () => { if (test()) throw enough; };
  try { await o.hand.goOn(); } catch (e) { if (e !== enough) throw e; } finally { o.each = null; o.t.letAll(); }
}

// SPOILERS. What Dwell Time can't be finished without, and the moments when it could go missing: walking away before it's picked up,
// closing the page before and after, and falling just as a boss does. The falls are arranged; everything else is done by buttons.
import test from 'node:test';
import assert from 'node:assert/strict';
import { played, pauseAndSave, closeAndContinue, copy, watch } from './helpers.mjs';

const ORDER = ['post', 'home', 'count'];
// [what, room, the id of what gives it]
const NEEDED = [
  ['killcmd', 'flat', 'firstchest'], ['sniffer', 'slots', 'snifferchest'], ['postkey', 'darkmail', 'carrier2'], ['patch', 'clearing', 'patchchest'],
  ['ping', 'kitchen', 'pingchest'], ['housekey', 'dining', 'housekeyhere'], ['bankkey', 'market', 'bankkeyhere'], ['restore', 'vaultl', 'restorechest'],
  ['vaultkey', 'waiting', 'vaultkeyhere'], ['porterbadge', 'corridor', 'porterhere'],
  ['heartbeat', 'boss1', 'postheart'], ['heartbeat', 'living', 'homeheart'], ['heartbeat', 'boss3', 'countheart'],
];
const there = (t, id) => { const a = t.tagged(id); return !!a && !a.hidden && !a.looted && !a.opened; };
const has = (t, item, was) => (item === 'heartbeat' ? t.w.state.maxHp > was : !!t.w.state.items[item]);

// Plays up to the very step on which something is so.
const reach = async (test) => { const o = await played(7, { order: ORDER, until: () => true }); await watch(o, () => o.t.w?.room && test(o.t)); return o; };

for (const [item, room, id] of NEEDED) {
  test(`${item} in ${room}: still there after walking away and after closing the page, and given once`, async () => {
    const o = await reach((t) => t.free && t.w.room.id === room && there(t, id));
    const { t, hand } = o, was = t.w.state.maxHp;
    assert.equal(has(t, item, was), false);
    if (item === 'heartbeat') await hand.at(room, 4, 8); // round it, not over it
    const other = hand.plan((n) => n.room !== room)?.at(-1).room;
    if (other) { await hand.room(other); await hand.room(room); await hand.settle(); assert.equal(has(t, item, was), false); }
    await pauseAndSave(o); await closeAndContinue(o);
    if (item === 'heartbeat') { await hand.room(room); await hand.at(room, 7, 5); } else await watch(o, () => t.w && has(t, item, was));
    await hand.settle();
    if (item === 'heartbeat') assert.equal(t.w.state.maxHp, was + 2); else assert.equal(t.w.state.items[item], 1);
    await pauseAndSave(o); await closeAndContinue(o);
    assert.ok(has(t, item, was), 'still there after closing the page');
    if (hand.plan((n) => n.room === room)) { await hand.room(room); await hand.settle(); assert.equal(there(t, id), false, 'not to be had again'); }
    await hand.goOn();
    assert.ok(t.ended);
  });
}

const BOSSES = [['Postmark', 'boss1'], ['Shepherd', 'living'], ['Ledger', 'boss3'], ['Monday', 'monday']];
// The hearts are extras, so what counts is that each one found is one more, and only one.
const hearts = (state) => state.maxHp - 2 * Object.entries(state.flags).filter(([k, v]) => v && /heart\w*\/gone$/.test(k)).length;
const last = (o) => { const { state } = o; return { hearts: hearts(state), clues: Object.keys(state.clues).sort(), journal: state.journal, chapter: state.vars.chapter }; };
let calm;
for (const [name, room] of BOSSES) {
  for (const [when, wait] of [['a step before', -1], ['on the same step', 0], ['a step after', 1], ['while they talk', 40], ['as the hero is free again', 'free']]) {
    test(`${name} falls, and so does the hero ${when}: nothing is lost and nothing comes twice`, async () => {
      // Once undisturbed, to learn on which step the boss goes down.
      const find = () => reach((t) => t.w.room.id === room && t.w.foes().length > 0);
      const down = (o) => o.t.w?.room?.id === room && !o.t.w.foes().length;
      const o = await find(); await watch(o, () => down(o));
      const at = o.t.frame, again = await find();
      let hit = false;
      again.each = () => {
        const { t } = again;
        if (hit || !(wait === 'free' ? t.frame > at && t.free : t.frame === at + wait)) return;
        hit = true; t.w.state.hp = 0;
      };
      await again.hand.goOn();
      assert.ok(hit); assert.ok(again.C.falls >= 1, 'the hero fell'); assert.ok(again.t.ended);
      calm ||= await played(7, { order: ORDER });
      assert.deepEqual(last(again.t.w ? { state: again.t.w.state } : { state: again.t.slot.read() }), last({ state: calm.t.w?.state ?? calm.t.slot.read() }));
    });
  }
}

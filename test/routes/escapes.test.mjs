// SPOILERS. The three traces and the last escape in Dwell Time, played on the real engine: getting out, running out of time,
// falling, closing the page, and the very last moment.
// Help is given on purpose where it says so: full hearts, a clock set near its end, or a fall at a chosen moment.
import test from 'node:test';
import assert from 'node:assert/strict';
import { played, pauseAndSave, closeAndContinue, belongings, nothingLeft, copy, watch } from './helpers.mjs';

const ORDER = ['post', 'home', 'count'];
const ESCAPES = [
  { name: "Postmark's trace", done: 'post_done', named: 'post_named', quest: 'postmark', clue: 'postmark', seconds: 75, back: ['counter', 7, 8], out: ['flat', 7, 7], fine: 15 },
  { name: "Shepherd's trace", done: 'home_done', named: 'home_named', quest: 'shepherd', clue: 'shepherd', seconds: 75, back: ['porch', 7, 8], out: ['flat', 7, 7], fine: 15 },
  { name: "Ledger's trace", done: 'count_done', named: 'count_named', quest: 'ledger', clue: 'ledger', seconds: 75, back: ['lobby3', 7, 8], out: ['flat', 7, 7], fine: 15 },
  { name: 'the way out from Monday', done: 'core_done', named: 'monday_down', seconds: 211, back: ['intake', 7, 7], out: ['machine', 7, 6], fine: 0 },
];
const count = (log, words) => log.filter((l) => l.includes(words)).length;
const CAUGHT = /TRACED\.|TIME'S UP/;
const caught = (o) => o.log.filter((l) => CAUGHT.test(l)).length;
const whereabouts = (o) => [o.t.w.room.id, ...o.hand.mid()];

for (const x of ESCAPES) {
  // Played up to the moment the clock starts, then saved on the pause screen.
  let saved;
  const start = () => (saved ||= (async () => {
    const o = await played(7, { order: ORDER, until: (t, V) => V(x.named) && t.free && !!t.w.state.countdown });
    assert.equal(o.t.w.state.countdown.full, x.seconds * 60);
    return pauseAndSave(o);
  })());
  // Carries on from there, with so many ticks left if the test says so.
  const from = async (left = null) => {
    const save = copy(await start());
    if (left !== null) save.countdown.left = left;
    const o = await played(7, { order: ORDER, save, until: () => true });
    assert.equal(o.t.w.state.countdown.left <= (left ?? save.countdown.left), true);
    return o;
  };
  const over = (o) => !!o.t.w.state.vars[x.done];
  const chapters = (o) => o.t.w.state.vars.chapter;
  const onOut = (o) => watch(o, () => over(o) && o.t.free);
  const checkOut = (o, before) => {
    const s = o.t.w.state;
    assert.deepEqual(whereabouts(o), x.out); nothingLeft(o);
    assert.ok(over(o));
    if (x.quest) { assert.equal(s.journal[x.quest], 'done'); assert.ok(s.clues[x.clue]); assert.equal(s.vars.chapter, before + 1); }
  };

  test(`${x.name}: getting out happens once, and the clock is gone for good`, async () => {
    const o = await from(), was = chapters(o);
    await onOut(o); checkOut(o, was);
    assert.equal(caught(o), 0);
    const then = belongings(o.t.w.state);
    await o.hand.step(x.seconds * 60 + 120); // long enough for a clock left running to end
    assert.equal(caught(o), 0); assert.deepEqual(belongings(o.t.w.state), then);
    await o.hand.goOn(); assert.ok(o.t.ended);
  });

  test(`${x.name}: standing still until time runs out costs what it says, once, and the way out still works`, async () => {
    const o = await from(), before = copy(o.t.w.state), { t, hand } = o;
    let n = 0;
    while (t.w.state.countdown && n++ < x.seconds * 60 + 600) await hand.step(1);
    assert.equal(before.countdown.left - 60 < n && n <= before.countdown.left + 600, true, `after ${n} steps`);
    await hand.settle();
    const s = t.w.state;
    assert.deepEqual(whereabouts(o), x.back); nothingLeft(o);
    assert.equal(caught(o), 1);
    assert.equal(s.coins, Math.max(0, before.coins - x.fine)); assert.equal(s.hp, s.maxHp);
    for (const k of ['items', 'clues', 'journal', 'keyring', 'maxHp']) assert.deepEqual(s[k], before[k], k);
    assert.equal(over(o), false);
    await hand.step(x.seconds * 60 + 120);
    assert.equal(caught(o), 1);
    await onOut(o); checkOut(o, before.vars.chapter);
    await hand.goOn(); assert.ok(t.ended);
  });

  test(`${x.name}: a fall gives the whole time back, and so does another, and then out`, async () => {
    const o = await from(600), { t, hand } = o, was = chapters(o);
    for (let i = 1; i <= 2; i++) {
      await hand.step(120);
      t.w.state.hp = 0; // the fall itself is arranged
      o.C.calm = true; // and "Carry on" picked
      await hand.step(2); await hand.settle();
      assert.ok(t.w.state.countdown.left > x.seconds * 60 - 300, 'the whole time again'); assert.ok(t.w.state.hp > 0);
      assert.equal(caught(o), 0);
    }
    await onOut(o); checkOut(o, was);
    await hand.goOn(); assert.ok(t.ended);
  });

  test(`${x.name}: closing the page keeps the seconds left and everything found`, async () => {
    const o = await from(), { t, hand } = o, was = chapters(o);
    await hand.step(300);
    const save = await pauseAndSave(o);
    await closeAndContinue(o);
    assert.ok(save.countdown.left - t.w.state.countdown.left < 120);
    assert.deepEqual({ ...belongings(t.w.state), countdown: 0 }, { ...belongings(save), countdown: 0 });
    await onOut(o); checkOut(o, was);
    // And once out, it stays that way.
    await pauseAndSave(o); await closeAndContinue(o);
    assert.ok(over(o)); nothingLeft(o); assert.equal(chapters(o), was + (x.quest ? 1 : 0));
    await hand.goOn(); assert.ok(t.ended);
  });

  test(`${x.name}: on the last tick it's one thing or the other, never both`, async () => {
    // How many ticks this way out takes. The same buttons follow, whatever the clock says.
    const o = await from(), begun = o.t.w.state.countdown.left; let left = begun;
    await watch(o, () => { if (over(o)) return true; left = o.t.w.state.countdown.left; return false; });
    const ticks = begun - left;
    const results = [];
    for (const spare of [2, 1, 0, -1]) {
      const r = await from((await start()).countdown.left - left + spare), was = chapters(r);
      // Whichever comes first, then all that follows from it.
      let first = null;
      await watch(r, () => { first ||= over(r) ? 'out' : CAUGHT.test(r.t.top?.lines?.join?.(' ')) ? 'caught' : null; return first; });
      await r.hand.settle(); await r.hand.step(120);
      const got = first === 'out', late = caught(r);
      assert.deepEqual([over(r), late], got ? [true, 0] : [false, 1], `with ${spare} to spare`);
      nothingLeft(r);
      if (got) checkOut(r, was); else assert.deepEqual(whereabouts(r), x.back);
      results.push(got ? 'out' : 'caught');
      await r.hand.goOn(); assert.ok(r.t.ended);
      assert.equal(caught(r), late);
    }
    assert.deepEqual(results, ['out', 'out', 'caught', 'caught'], `a way out of ${ticks} ticks`);
  });
}

// SPOILERS: plays Carlucci's from New Game to a saved ending with nobody topping up its hearts, and gets it knocked down on purpose.
// CAR-003. What it can't say is whether the fights are fun, or fair to a person.
import test from 'node:test';
import assert from 'node:assert/strict';
import { gumshoe, actOne, actTwo, actThree, verdict } from './gumshoe.mjs';

const CASE = ['It was someone here', 'Nonna Rosa', "The Don's last page", 'The tin, NOT SUGAR', 'The dumbwaiter', 'The truth', "That's how it ended"];
// Anything that goes wrong says where the hero was, how they were doing, and the last keys pressed.
const told = async (g, play) => { try { return await play(); } catch (e) { e.message += `\n${g?.report() ?? ''}`; throw e; } };

async function whole(seed) {
  let t = null, least = Infinity;
  const watch = (now) => { t = now; const hp = now.w?.state.hp; if (hp > 0) least = Math.min(least, hp); };
  const g = await actOne({ seed, refill: false, watch });
  return told(g, async () => {
    await actTwo(g); await actThree(g);
    await g.leave('up'); await g.use(10, 5); await g.leave('down');
    await verdict(g, ...CASE);
    assert.ok(t.ended);
    const s = t.slot.read();
    assert.equal(s.vars.ending, 1); assert.equal(s.vars.cleared, 4); assert.equal(s.vars.things, 4);
    assert.equal(s.journal.sunrise, 'done'); assert.equal(s.journal.killer, 'done');
    for (const id of ['umbrella', 'cellarkey', 'lighter', 'boothkey', 'winekey', 'slugger', 'valve']) assert.equal(s.items[id], 1, id);
    return { seed, steps: t.frame, rooms: g.rooms.length, places: new Set(g.rooms).size, hurt: g.hurt, least, falls: g.falls, retries: g.retries, ending: s.vars.ending };
  });
}

for (const seed of [1, 2, 3]) {
  test(`seed ${seed} gets from New Game to a saved ending under normal damage, the same way twice`, async (t) => {
    const one = await whole(seed);
    t.diagnostic(`seed ${seed}: ${one.steps} steps, ${one.rooms} rooms entered, ${one.places} different, ${one.hurt} half hearts lost, lowest ${one.least}, ${one.falls.length} falls [${one.falls.map((f) => `${f.room}, woke in ${f.wakes}`).join('; ')}], ${one.retries.length} retries [${one.retries.join('; ')}], ending ${one.ending}`);
    assert.ok(one.hurt > 0, 'nothing ever hurt the hero, so this proved nothing');
    assert.deepEqual(await whole(seed), one);
  });
}

// ---- falling on purpose ----
const BASE = { don_dead: 1, act1_done: 1, fed: 1, paulie_moved: 1, broke: 4 };
const DOWN = { ...BASE, act2_done: 1, saw_office: 1, safe_open: 1, panel_open: 1, frankie_down: 1, met_frankie: 1 };
const set = (room, x, y, vars, more = {}) => gumshoe({ refill: false, start: { room, x, y, hp: 1, vars, items: { umbrella: 1, slugger: 1, lighter: 1 }, journal: { killer: 'open', halfpast: 'open' }, ...more } });

// Waits with one half heart for an enemy to finish the job, and gets up again.
async function fallNow(g, { room, wakes }) {
  assert.equal(g.here(), room);
  let woke = null;
  for (let n = 0; n < 6000 && !woke; n++) {
    try { if (g.t.free) await g.step(); else await g.settle(); } catch (e) { if (!/^fell/.test(e.message)) throw e; woke = e; }
  }
  assert.ok(woke, 'nothing knocked the hero down');
  assert.equal(g.falls.length, 1); assert.equal(g.falls[0].room, room);
  assert.equal(g.here(), wakes); assert.ok(g.t.free); assert.ok(g.state().hp > 1);
  await moves(g);
}
// The hero answers to the keys again.
async function moves(g) {
  const { x, y } = g.t.w.player;
  for (const d of ['up', 'right', 'left', 'down']) {
    g.t.hold(d); await g.step(6); g.t.let(d); await g.step(1);
    if (g.t.w.player.x !== x || g.t.w.player.y !== y) return;
  }
  assert.fail(`cannot move in ${g.here()}`);
}
const saved = (g) => g.t.slot.read();

test('falling to Frankie the Cork: back at his door, and he can be beaten', async () => {
  const g = await set('v_press', 3, 5, { ...BASE, met_flo: 1, booth_named: 1, cards_done: 1 }, { items: { umbrella: 1, slugger: 1, lighter: 1, winekey: 1 }, journal: { below: 'open' } });
  await told(g, async () => {
    await fallNow(g, { room: 'v_press', wakes: 'v_press' });
    assert.ok(!g.state().vars.frankie_down); assert.ok(g.t.actor('enemy:frankie'));
    await g.part('Frankie', { at: 'v_press', done: () => g.state().vars.frankie_down, run: () => g.fight(), to: 'v_racks' });
    await g.step(60); await g.reload();
    assert.equal(g.here(), 'v_racks'); assert.equal(g.state().vars.frankie_down, 1); assert.equal(g.state().items.slugger, 1);
    await g.ask(5, 3, 'Pull it'); await g.leave('left');
    assert.equal(g.here(), 'v_office');
  });
});

test('falling to Cold Cuts Caputo: back at his stairs, and he can be beaten', async () => {
  const g = await set('i_hall', 3, 8, { ...DOWN, drained: 1, iced: 1, saw_ante: 1, found_cig: 1, found_link: 1, found_pencil: 1, things: 3 }, { items: { umbrella: 1, slugger: 1, valve: 1 }, flags: { '@u_ante/switch': true } });
  await told(g, async () => {
    await fallNow(g, { room: 'i_hall', wakes: 'i_hall' });
    assert.ok(!g.state().vars.caputo_down);
    // How seed 1 used to get lost: out by the stairs in the middle of the fight, taking the empty room for a win.
    await g.go('u_ante');
    assert.ok(!g.state().vars.caputo_down); assert.equal(g.state().vars.iced, 1);
    await g.part('Caputo', { at: 'i_hall', done: () => g.state().vars.caputo_down && g.state().vars.found_mint, run: async () => { await g.fight(); await g.use(13, 9); }, to: 'i_house' });
    assert.equal(g.state().vars.things, 4); assert.equal(g.state().vars.don_found, 1);
    await g.step(60); await g.reload();
    assert.equal(g.here(), 'i_house'); assert.equal(g.state().vars.caputo_down, 1); assert.equal(g.state().vars.things, 4); assert.equal(g.state().items.valve, 1);
    await g.go('i_hall'); assert.ok(!g.t.actor('enemy:caputo')); assert.ok(!g.t.tagged('drop_mint'));
  });
});

test('falling by the river, before and after the box: the wheel is found once, and the way on stays open', async () => {
  const g = await set('u_drip', 8, 5, { ...DOWN, found_cig: 1, things: 1 }), v = () => g.state().vars;
  await told(g, async () => {
    // Before: walks in with one half heart, and stands about.
    while (g.here() !== 'u_dock') await g.go('u_dock');
    await fallNow(g, { room: 'u_dock', wakes: g.state().checkpoint.room });
    assert.ok(!g.state().items.valve); assert.equal(v().things, 1);
    await g.part('the river', { at: 'u_dock', done: () => g.state().items.valve && v().found_link, run: async () => { await g.fight(); if (!v().found_link) await g.use(7, 8); await g.use(11, 5); } });
    assert.equal(g.state().items.valve, 1); assert.equal(v().things, 2);
    await g.go('u_drip'); await g.step(60);               // walking into a room saves
  });
  // After: the same, from what that saved, with one half heart again.
  const { at, ...kept } = saved(g), again = await gumshoe({ seed: 5, refill: false, start: { ...kept, checkpoint: undefined, entrance: undefined, room: 'u_drip', x: 8, y: 5, hp: 1 } });
  await told(again, async () => {
    await fallNow(again, { room: 'u_drip', wakes: 'u_drip' });
    assert.equal(again.state().items.valve, 1); assert.equal(again.state().vars.things, 2);
    await again.part('the river again', { at: 'u_dock', done: () => again.here() === 'u_dock', run: () => {} });
    assert.ok(!again.t.tagged('drop_link')); assert.ok(!again.t.actor('treasure'));
    await again.part('the pipe', { at: 'u_sluice', done: () => again.state().vars.drained, run: () => again.use(12, 3), to: 'u_ante' });
    await again.step(60); await again.reload();
    assert.equal(again.here(), 'u_ante'); assert.equal(again.state().vars.drained, 1); assert.equal(again.state().items.valve, 1);
    await again.go('u_sluice'); await again.go('u_ante');
  });
});

test('the ice stairs stay open once they are, through a fall, leaving, and coming back to a saved game', async () => {
  const g = await set('u_ante', 13, 6, { ...DOWN, drained: 1, found_cig: 1, found_link: 1, found_pencil: 1, things: 3 }, { hp: 6, items: { umbrella: 1, slugger: 1, valve: 1 } });
  await told(g, async () => {
    await g.push(9, 8, 'left', 1); await g.push(8, 8, 'up', 4);         // the puzzle, solved for real
    await g.go('i_hall'); await fallNow(g, { room: 'i_hall', wakes: 'i_hall' });
    await g.go('u_ante'); await g.go('u_sluice'); await g.step(60); await g.reload();
    await g.part('the stairs', { at: 'i_hall', done: () => g.here() === 'i_hall', run: () => {} });
    assert.ok(g.t.actor('enemy:caputo'));
  });
});

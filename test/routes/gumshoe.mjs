// SPOILERS: plays Carlucci's by pressing buttons. It walks the real rooms, talks, picks answers and fights the rats.
import { play } from '8bit-quest-engine/test/play/harness.mjs';
import { gather } from '8bit-quest-engine/quest/compile.js';
import { reader } from '8bit-quest-engine/scripts/files.mjs';

export const files = await gather('main.quest', reader('carluccis'));
const SPINS = new Set([...Object.values(files).join('\n').matchAll(/^enemy (\w+) .*behavior=spin/gm)].map((m) => `enemy:${m[1]}`));
const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

// How each room is left, for finding the way back after a fall.
const EXITS = {
  kitchen: { dining: 'down', pantry: 'right', alley: [3, 0] }, pantry: { kitchen: 'left' }, alley: { kitchen: [7, 2] }, dining: { kitchen: 'up', stage: 'right', foyer: 'down' },
  foyer: { dining: 'up', hall: 'right' }, hall: { foyer: 'left', stage: 'up' }, stage: { dining: 'left', hall: 'down' },
  c_bar: { v_casks: [12, 2] }, v_casks: { v_press: 'right' }, v_press: { v_racks: 'up' },
  u_shaft: { u_drip: 'right' }, u_drip: { u_shaft: 'left', u_dock: 'right', u_sluice: 'down' }, u_dock: { u_drip: 'left' },
  u_sluice: { u_drip: 'up', u_ante: 'left' }, u_ante: { u_sluice: 'right', i_hall: [2, 3] }, i_hall: { u_ante: [2, 10], i_house: 'right' }, i_house: { i_hall: 'left', alley: [2, 1] },
};
// The hero fell and woke up somewhere else, or a fight ended up in another room. Whatever was planned has to be planned again.
export class Astray extends Error {}

// `refill` keeps every heart full, for tests that are about the story. Without it the hero is hurt, falls and gets up like anybody's.
export async function gumshoe({ seed = 1, start = null, watch = null, refill = true, most = 400000 } = {}) {
  const t = await play({ files, seed, record: false, start }), said = [];
  const g = { t, said, wants: [], types: [], state: () => t.w.state, here: () => t.w.room.id, hurt: 0, falls: [], retries: [], rooms: [], keys: [] };
  let lastTop = null, hp = null, fell = false;
  const look = () => {
    const s = t.w?.state, id = t.w?.room?.id;
    if (!s || !id) { hp = null; return; }
    if (g.rooms.at(-1) !== id) g.rooms.push(id);
    if (hp !== null && s.hp < hp) g.hurt += hp - s.hp;
    if (hp > 0 && s.hp <= 0) { fell = true; g.falls.push({ room: id, step: t.frame, wakes: s.checkpoint.room }); }
    hp = s.hp;
    const keys = [...t.held].join('+');
    if (g.keys.at(-1)?.[1] !== keys) { g.keys.push([t.frame, keys]); if (g.keys.length > 24) g.keys.shift(); }
  };
  const step = async (n = 1) => {
    while (n-- > 0) {
      if (t.frame > most) throw new Error(`still playing after ${most} steps`);
      await t.step(); look();
      if (refill && t.w && t.w.state.hp > 0) hp = t.w.state.hp = t.w.state.maxHp;
      if (watch) await watch(t);
    }
  };
  // Where things stand, for a failure that has to be looked into.
  g.report = () => {
    const w = t.w, s = w?.state, j = s ? Object.keys(s.journal).filter((k) => s.journal[k] === 'open') : [];
    return `Seed ${seed}, step ${t.frame}, in ${w?.room?.id} with ${s?.hp} of ${s?.maxHp}. Checkpoint ${s?.checkpoint.room}. Open: ${j.join(', ')}. Falls: ${JSON.stringify(g.falls)}. Last rooms: ${g.rooms.slice(-8).join(' > ')}. Last keys: ${g.keys.map(([n, k]) => `${n} ${k || '-'}`).join(', ')}`;
  };
  const tap = async (b, n = 2) => { t.hold(b); await step(1); t.let(b); await step(n); };
  const only = (b) => { for (const d in DIRS) if (d !== b) t.let(d); if (b) t.hold(b); };
  const mid = () => { const h = t.w.player; return [Math.floor((h.x + 8) / 16), Math.floor((h.y + 11) / 16)]; };

  // Hears everything out. Answers come from g.wants, in order, and what to type from g.types. Otherwise it backs out.
  g.settle = async () => {
    t.letAll();
    for (let n = 0; n < 40000; n++) {
      if (t.ended) return;
      if (t.free && n > 1) { if (fell) { fell = false; throw new Astray(`fell, and woke in ${g.here()}`); } return; }
      const { top } = t;
      if (t.e.fading || t.e.fadeLevel) { await step(); continue; }
      if (top !== lastTop) { lastTop = top; if (top.lines && top.blanks === undefined) said.push(`${top.name || '*'}: ${top.lines.join(' ')}`); }
      if (top.items) {
        const labels = top.items.map((i) => i.label), first = ['Start', 'Continue', 'Carry on'].includes(labels[0]);
        const at = first ? 0 : labels.findIndex((l) => l === g.wants[0]);
        if (!first && at >= 0) g.wants.shift();
        const want = at >= 0 ? at : labels.length - 1;
        for (let k = 0; k < 40 && t.top === top && top.i !== want; k++) await tap('down', 1);
        if (t.top === top) await tap('a');
      } else if (top.blanks !== undefined) {
        if (top.closed || !top.answer) { await step(); continue; }
        if (!g.types.length) throw new Error(`nothing to type for: ${top.lines.join(' ')}`);
        t.e.input.typedNext.push(...g.types.shift()); await step(2); t.e.input.typedNext.push('Enter'); await step(3);
      } else if (top !== t.w && n % 3 === 0) await tap('a', 1); else await step();
    }
    throw new Error(`stuck in ${t.w?.room.id}: ${said.slice(-3).join(' / ')}`);
  };

  const open = () => {
    const w = t.w, art = w.artOf(w.room), shut = new Set();
    for (const a of w.actors) if (!a.dead && !a.hidden && a.solid && !a.enemy && a !== w.player) for (let i = 0; i < Math.max(1, Math.round(a.w / 16)); i++) shut.add(`${Math.round(a.x / 16) + i},${Math.round(a.y / 16)}`);
    return (x, y) => x >= 0 && y >= 0 && x < 16 && y < 12 && !t.game.tiles[art[y][x]].solid && !shut.has(`${x},${y}`);
  };
  const exits = () => {
    const out = new Set(t.w.room.warps.flatMap((p) => (p.wide ? [0, 1] : [0]).map((i) => `${p.x + i},${p.y}`)));
    for (const a of t.w.actors) if (a.type === 'stairs' && !a.dead) out.add(`${Math.round(a.x / 16)},${Math.round(a.y / 16)}`);
    return out;
  };
  // Stairs and warps are walked onto on purpose, or not at all.
  const path = (goal) => {
    const ok = open(), way = exits(), [x, y] = mid(), list = [{ x, y }], seen = new Set([`${x},${y}`]);
    for (const n of list) {
      if (goal(n.x, n.y)) { const out = []; for (let k = n; k.from; k = k.from) out.unshift(k); return out; }
      for (const d in DIRS) { const nx = n.x + DIRS[d][0], ny = n.y + DIRS[d][1], k = `${nx},${ny}`; if (!seen.has(k) && ok(nx, ny) && (!way.has(k) || goal(nx, ny))) { seen.add(k); list.push({ x: nx, y: ny, d, from: n }); } }
    }
    return null;
  };
  g.reach = (x, y) => !!path((a, b) => Math.abs(a - x) + Math.abs(b - y) === 1);
  // Walks to a tile that passes, lining up with the grid before each turn. Stops if the room changes.
  g.walk = async (goal, what) => {
    const id = g.here();
    for (let n = 0; n < 4000; n++) {
      if (t.ended || (t.w && g.here() !== id)) return;
      if (!t.free) { await g.settle(); continue; }
      const p = path(goal);
      if (!p) throw new Error(`no way from ${id} ${mid()} to ${what}`);
      if (!p.length) { only(null); return; }
      const h = t.w.player, [cx, cy] = mid(), wide = !!DIRS[p[0].d][0], off = wide ? cy * 16 - h.y : cx * 16 - h.x;
      only(Math.abs(off) > 1.6 ? (wide ? (off < 0 ? 'up' : 'down') : off < 0 ? 'left' : 'right') : p[0].d);
      await step();
    }
    throw new Error(`never reached ${what} in ${id}`);
  };
  // Goes next to something, turns to it and presses A.
  g.use = async (x, y) => {
    await g.walk((a, b) => Math.abs(a - x) + Math.abs(b - y) === 1, `${x} ${y}`);
    const [a, b] = mid(), d = Object.keys(DIRS).find((k) => a + DIRS[k][0] === x && b + DIRS[k][1] === y);
    // Lines up first, or the engine slides the hero round the corner of whatever this is.
    for (let k = 0; k < 30 && t.free; k++) {
      const h = t.w.player, off = DIRS[d][0] ? b * 16 - h.y : a * 16 - h.x;
      if (Math.abs(off) < 1.6) break;
      only(DIRS[d][0] ? (off < 0 ? 'up' : 'down') : off < 0 ? 'left' : 'right'); await step();
    }
    only(d); await step(10); for (let k = 0; k < 40 && t.free && t.w.player.dir !== d; k++) await step(); await step(4); only(null); await step(2);
    if (t.free) await tap('a', 3);
    await g.settle();
  };
  g.onto = async (x, y) => { const id = g.here(); await g.walk((a, b) => a === x && b === y, `${x} ${y}`); for (const d of ['up', 'down']) { if (g.here() !== id) break; only(d); await step(20); } await g.settle(); };
  // Leaves by a side of the room.
  g.leave = async (d) => {
    const id = g.here(), side = { up: (x, y) => y === 0, down: (x, y) => y === 11, left: (x) => x === 0, right: (x) => x === 15 }[d];
    await g.walk(side, d);
    for (let n = 0; n < 200 && g.here() === id; n++) { only(d); await step(); }
    if (fell) await g.settle();
    if (g.here() === id) throw new Error(`could not leave ${id} by ${d}`);
    await g.settle();
  };
  // One step to whichever side is furthest from it, or none if here is as good as any.
  const dodge = async (foe) => {
    const h = t.w.player, ok = open(), way = exits(), [x, y] = mid(), far = (a, b) => Math.hypot(a * 16 - foe.x - (foe.w - 16) / 2, b * 16 - foe.y - (foe.h - 16) / 2);
    let best = null, most = far(h.x / 16, h.y / 16);
    if (most > 80) { only(null); await step(); return; }
    for (const d in DIRS) { const nx = x + DIRS[d][0], ny = y + DIRS[d][1]; if (nx > 0 && ny > 0 && nx < 15 && ny < 11 && ok(nx, ny) && !way.has(`${nx},${ny}`) && far(nx, ny) > most) { most = far(nx, ny); best = d; } }
    only(best); await step(3);
  };
  g.fight = async () => {
    const id = g.here();
    for (let n = 0; n < 9000; n++) {
      if (!t.free) { await g.settle(); continue; }
      if (g.here() !== id) throw new Astray(`left the fight in ${id} for ${g.here()}`);
      const h = t.w.player, foes = t.w.actors.filter((a) => a.enemy && !a.dead);
      if (!foes.length) { await step(10); await g.settle(); return; }
      // Something that whirls can only be hurt while it rests, which anybody can see. With hearts to lose, it's worth keeping clear until then.
      const wild = !refill && foes.find((a) => SPINS.has(a.type) && !a.resting);
      if (wild) { await dodge(wild); continue; }
      const f = foes.map((a) => ({ dx: a.x - h.x, dy: a.y - h.y })).sort((a, b) => Math.hypot(a.dx, a.dy) - Math.hypot(b.dx, b.dy))[0], flat = Math.abs(f.dx) > Math.abs(f.dy);
      const d = flat ? (f.dx < 0 ? 'left' : 'right') : f.dy < 0 ? 'up' : 'down', near = Math.hypot(f.dx, f.dy) < 26;
      if (near) { only(d); await step(1); only(null); await tap('a', 14); continue; }
      const fx = Math.round((h.x + f.dx) / 16), fy = Math.round((h.y + f.dy) / 16), p = path((a, b) => Math.abs(a - fx) + Math.abs(b - fy) <= 1);
      if (p?.length) { const [cx, cy] = mid(), wide = !!DIRS[p[0].d][0], off = wide ? cy * 16 - h.y : cx * 16 - h.x; only(Math.abs(off) > 1.6 ? (wide ? (off < 0 ? 'up' : 'down') : off < 0 ? 'left' : 'right') : p[0].d); await step(2); } else { only(d); await step(4); }
    }
    throw new Error(`could not clear ${g.here()}`);
  };
  // Pushes a block one way, so many tiles.
  g.push = async (x, y, d, n) => {
    const [dx, dy] = DIRS[d];
    await g.walk((a, b) => a === x - dx && b === y - dy, 'the block');
    for (let k = 0; k < 40; k++) { const h = t.w.player, off = dx ? (y - dy) * 16 - h.y : (x - dx) * 16 - h.x; if (Math.abs(off) < 1.6) break; only(dx ? (off < 0 ? 'up' : 'down') : off < 0 ? 'left' : 'right'); await step(); }
    for (let k = 0; k < 900; k++) {
      if (t.w.actors.some((a) => a.type === 'block' && !a.sliding && a.x === (x + dx * n) * 16 && a.y === (y + dy * n) * 16)) break;
      only(d); await step();
    }
    only(null); await step(4); await g.settle();
  };
  g.press = tap; g.step = step;
  // Closes the page, opens it again and picks Continue. Only what was saved is left.
  g.reload = async () => {
    t.letAll(); await t.reload(); lastTop = null;
    for (let n = 0; n < 600 && (!t.w || t.ended); n++) {
      if (t.top.items && t.top.items[0].label !== 'Continue') throw new Error('nothing was saved');
      await tap('a', 3);
    }
    await g.settle();
  };
  // Goes to a room, from wherever the hero really is.
  g.go = async (to) => {
    for (let n = 0; g.here() !== to; n++) {
      if (n > 20) throw new Error(`never got to ${to}`);
      const from = g.here(), list = [[from]], seen = new Set([from]);
      let way = null;
      for (const l of list) { if (l.at(-1) === to) { way = l; break; } for (const k in EXITS[l.at(-1)] || {}) if (!seen.has(k)) { seen.add(k); list.push([...l, k]); } }
      if (!way) throw new Error(`no way known from ${from} to ${to}`);
      const how = EXITS[from][way[1]];
      if (typeof how === 'string') await g.leave(how); else await g.onto(...how);
    }
  };
  // Something that can go wrong: do `run` in room `at` until `done`, then go to `to`. After a fall it starts again from the real room.
  g.part = async (name, { at, done, run, to = at, tries = 15 }) => {
    for (let n = 1; ; n++) {
      try {
        if (!done()) { await g.go(at); await run(); if (!done()) throw new Error(`${name}: played it through, and it still isn't done`); }
        await g.go(to);
        return;
      } catch (e) {
        if (!(e instanceof Astray)) throw e;
        g.retries.push(`${name}: ${e.message}`);
        if (n >= tries) throw new Error(`${name}: gave up after ${n} tries. ${e.message}`);
      }
    }
  };
  // Asks a suspect with these picks.
  g.ask = async (x, y, ...picks) => { g.wants = picks; await g.use(x, y); if (g.wants.length) throw new Error(`never offered "${g.wants[0]}"`); };
  await g.settle();
  return g;
}

// The whole act. `wrong` first shows everybody two things that prove nothing. `alley` also goes outside.
export async function actOne({ seed = 1, wrong = false, alley = true, watch = null, refill = true } = {}) {
  const g = await gumshoe({ seed, watch, refill }), has = (id) => !!g.state().items[id], looted = (id) => !!g.state().flags[`@${id}/looted`],
    show = async (x, y, what, item, bad) => { if (wrong) for (let i = 0; i < 2; i++) await g.ask(x, y, what, bad); await g.ask(x, y, what, item); };
  await g.onto(7, 4);                               // in from the snow
  await g.leave('up');                              // the toast
  await g.use(7, 3);                                // the glass
  await g.leave('down');
  await g.ask(4, 4, '9:00, Fr. D., alone');
  await g.leave('left');
  g.types = ['111']; await g.use(7, 4);
  g.types = ['214']; await g.use(7, 4);
  await g.onto(2, 7); await g.use(2, 1); await g.use(5, 3);
  await g.leave('right'); await g.leave('up'); await g.leave('up');
  await g.use(10, 2); await g.use(5, 5);
  if (g.state().vars.fed) throw new Error('fed too soon');
  await g.part('the pantry', { at: 'pantry', done: () => has('tomatoes'), run: async () => { await g.fight(); await g.use(13, 2); }, to: 'kitchen' });
  await g.use(10, 2); await g.use(5, 5);
  if (alley) await g.part('the alley', { at: 'alley', done: () => looted('alley/chest_2_4'), run: async () => { await g.fight(); await g.use(2, 4); }, to: 'kitchen' });
  await g.leave('down');
  if (alley) await g.ask(5, 3, 'Show him something', 'Moretti matchbook');
  await show(5, 3, 'Show him something', 'Wet camel coat', 'Kitchen slip');
  await g.leave('left'); await g.use(7, 1);
  await show(4, 7, 'Show him something', 'Reservation book', 'Kitchen slip');
  await g.leave('right'); await g.leave('right');
  await show(7, 3, 'Show her something', 'Train ticket', 'Kitchen slip');
  await g.leave('down');
  await show(13, 4, 'Show him something', 'Kitchen slip', 'Train ticket');
  await g.use(13, 4);
  await g.use(13, 3); await g.onto(13, 2);
  await g.press('b', 20); await g.settle();
  g.types = ['SWORDFISH']; await g.use(7, 0);
  g.types = ['LUCIA']; await g.use(7, 0);
  return g;
}

// Act Two, from the dance floor. `careless` guesses wrong at everything first. `poems` does the side quest too.
export async function actTwo(g, { careless = false, poems = true } = {}) {
  const at = (id) => { if (g.here() !== id) throw new Error(`in ${g.here()}, not ${id}`); };
  at('c_floor');
  await g.leave('up'); await g.use(6, 4);           // Flo's two favors
  await g.leave('down'); await g.use(10, 9);
  await g.leave('left'); await g.use(6, 4);
  await g.leave('right');
  if (poems) { await g.leave('right'); await g.use(12, 8); await g.leave('left'); }
  await g.leave('up');
  if (careless) await g.use(6, 4);                  // too soon: not everybody has been heard
  if (poems) await g.use(13, 9);
  await g.leave('right');
  if (poems) await g.use(2, 9);
  await g.ask(8, 5, 'Deal me in');
  if (careless) await g.ask(8, 5, 'Deal me in');
  if (g.state().vars.cards_done) throw new Error('won without the trick');
  await g.ask(12, 5, 'Hang it up'); await g.ask(8, 5, 'Deal me in');
  await g.leave('left');
  if (careless) { await g.ask(6, 4, 'Lenny'); await g.ask(6, 4, 'Lucky'); }
  await g.ask(6, 4, 'Mickey');
  await g.leave('left'); await g.use(9, 5); await g.use(4, 2);
  await g.leave('right'); await g.use(6, 4);
  if (poems) {                                      // back upstairs to the poet
    await g.leave('down'); await g.onto(7, 11); at('landing'); await g.onto(7, 10); at('hall');
    await g.use(10, 5); await g.onto(13, 2); await g.use(7, 0); at('c_floor'); await g.leave('up');
  }
  await g.use(12, 3);
  await g.part('Frankie', { at: 'v_press', done: () => g.state().vars.frankie_down, run: () => g.fight(), to: 'v_racks' });
  if (careless) await g.ask(12, 3, 'Pull it');
  await g.ask(5, 3, 'Pull it');
  await g.leave('left'); at('v_office');
  await g.use(7, 4);
  if (careless) { g.types = ['1909']; await g.use(11, 1); }
  g.types = ['4000']; await g.use(11, 1);
  return g;
}

// Act Three, from the Don's office. `careless` misses things, shows people the wrong ones, and has to go back.
export async function actThree(g, { careless = false } = {}) {
  const v = () => g.state().vars, has = (id) => !!g.state().items[id];
  await g.onto(6, 6);                               // the hatch
  await g.part('the drips', { at: 'u_drip', done: () => v().found_cig, run: () => g.use(13, 7) });
  if (careless) await g.part('the pipe, too soon', { at: 'u_sluice', done: () => v().saw_water, run: () => g.use(12, 3) });
  await g.part('the river', { at: 'u_dock', done: () => has('valve') && v().found_link, run: async () => {
    await g.fight(); if (!v().found_link) await g.use(7, 8); if (!has('valve')) await g.use(11, 5);
  } });
  await g.part('the pipe', { at: 'u_sluice', done: () => v().drained, run: () => g.use(12, 3), to: 'u_ante' });
  await g.part('the ice blocks', { at: 'u_ante', done: () => v().iced && v().found_pencil, run: async () => {
    if (careless) { await g.push(9, 8, 'down', 1); await g.go('u_sluice'); await g.go('u_ante'); }
    if (!v().found_pencil) await g.use(13, 9);
    await g.push(9, 8, 'left', 1); await g.push(8, 8, 'up', 4);
  } });
  await g.part('Caputo', { at: 'i_hall', done: () => v().caputo_down && v().found_mint, run: async () => { await g.fight(); await g.use(13, 9); }, to: 'i_house' });
  for (const [x, y] of [[8, 4], [10, 4], [5, 4], [13, 1], [12, 9]]) await g.use(x, y);
  await g.part('the way back up', { at: 'kitchen', done: () => g.here() === 'kitchen', run: () => {} }); // past anybody still in the alley
  const ask = async (x, y, what, thing, bad) => { await g.ask(x, y, 'Half past three'); if (careless) await g.ask(x, y, what, bad); await g.ask(x, y, what, thing); };
  await g.ask(10, 2, 'Half past three'); await g.use(8, 5);
  await g.part('the tin', { at: 'pantry', done: () => !!g.state().clues.tin, run: () => g.use(5, 1), to: 'dining' });
  const F = 'Something I found';
  await ask(5, 3, F, 'Gold cuff link', 'Peppermint');
  if (careless) { await g.use(5, 3); if (g.t.ended) throw new Error('ended too soon'); }
  await g.leave('left'); await ask(4, 7, F, 'Peppermint', 'Pencil stub'); await g.leave('right');
  await g.leave('right'); await ask(7, 3, F, 'Lipstick cigarette', 'Gold cuff link'); await ask(5, 4, F, 'Pencil stub', 'Peppermint');
  await g.leave('left'); await g.use(5, 3);
  await g.step(60);
  return g;
}

// Act Four: sits in the chair and answers, in order, whatever is asked. The last answer closes the case.
export async function verdict(g, ...picks) {
  await g.ask(7, 3, ...picks);
  await g.step(300);                                // the closing screen comes up, and the game is saved
  return g;
}

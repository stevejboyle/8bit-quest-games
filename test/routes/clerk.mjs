// SPOILERS: plays The Conspiratorium from start to finish by pressing buttons.
// It knows the answers and what there is to do, works out its own way there, and says so when nothing is left to do.
import { play } from '8bit-quest-engine/test/play/harness.mjs';
import { gather } from '8bit-quest-engine/quest/compile.js';
import { reader } from '8bit-quest-engine/scripts/files.mjs';

export const files = await gather('main.quest', reader('conspiratorium'));
const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }, BACK = { up: 'down', down: 'up', left: 'right', right: 'left' };
const CODES = { RECORDS: '1145', 'B I N G O': '71052', 'TOWER 3': '1977', LABORATORY: 'REDACTED', "THAT'S ONE": 'HOP', 'THE BIG CLOCK': '1115', 'WHO IS THE GRAND': 'TRAINEE' };
const LINES = { 'CHECKING ACCOUNTS': 'hers', 'WINNERS THIS WEEK': 'hers', 'MISSING SOCKS: PAIRS': 'lonely', 'TERMS AND CONDITIONS': 'exitclause' };
const PHONE = { wake: 'Wake up the world', call: 'Take the call', car: "I don't have a car." };
// What stands still in a room and is in the way there.
const FIXED = ['npc', 'sign', 'chest', 'lock', 'crack', 'block', 'statue', 'bush'];
// Bars that open, or only fall, as the hero comes in from the other side.
const COMES_IN = { records: true, m_crater: true, c_throne: true };

// `endings` is which ways to answer the last phone call, in order. `first` is which of Area 52 and the Moon to do first. `extras` also does
// the side quests. `wander` is how many other things to look at on the way. `refill` keeps the hearts full. `save` carries on from a save,
// and `start` and `from` from one of the places to jump to, with the first thing there is left to do.
export async function run(seed, { endings = ['wake'], first = 'area', extras = false, wander = 0, refill = true, save = null, start = null, from = null, until = null, limit = 3e6, verbose = false } = {}) {
  let luck = Math.imul(seed, 7919) >>> 0;
  const roll = (n) => { luck = (Math.imul(luck, 1103515245) + 12345) >>> 0; return (luck >>> 16) % n; };
  const t = await play({ files, seed, record: false, start });
  if (save) { t.slot.write(save); await t.reload(); }
  const { game } = t, log = [], visited = new Set(), said = new Set(), falls = [], hurts = {};
  const S = () => t.w.state, V = (n) => S().vars[n] || 0, I = (n) => !!S().items[n], F = (k) => t.w.flag(`@${k}`), here = () => t.w.room.id;
  const say = (m) => { log.push(m); if (verbose) console.log(m); };
  let lastRoom = '', lastTop = null, lastHp = 0, pick = null, left = [...endings];

  const step = async (n = 1) => {
    while (n-- > 0) {
      await t.step();
      if (t.frame > limit) throw new Error('ran out of time');
      if (!t.w) continue;
      if (here() !== lastRoom) { lastRoom = here(); visited.add(lastRoom); say(`@${lastRoom} ${t.frame}`); }
      const s = S();
      if (s.hp < lastHp) hurts[lastRoom] = (hurts[lastRoom] || 0) + lastHp - s.hp;
      if (refill && s.hp > 0) s.hp = s.maxHp;
      lastHp = s.hp;
    }
  };
  const tap = async (b, n = 2) => { t.hold(b); await step(1); t.let(b); await step(n); };
  const only = (b) => { for (const d in DIRS) if (d !== b) t.let(d); if (b) t.hold(b); };

  // Hears everything out until the hero can move, answering what is asked.
  async function settle() {
    t.letAll();
    for (let n = 0; ; n++) {
      if (t.ended || (t.free && n > 1)) return;
      if (n > 60000) throw new Error(`never free again: ${JSON.stringify(t.snapshot().screens).slice(0, 300)}`);
      const { top } = t;
      if (top !== lastTop) {
        lastTop = top;
        if (top.lines && !top.def && top.blanks === undefined) { const x = `${top.name || '*'}: ${top.lines.join(' ')}`; say(`   ${x}`); said.add(x); }
      }
      if (t.e.fading || t.e.fadeLevel) { await step(1); continue; }
      if (top.items) {
        const labels = top.items.map((i) => i.label);
        let want = roll(labels.length);
        if (['Continue', 'Start', 'Carry on'].includes(labels[0])) { want = 0; if (labels[0] === 'Carry on' && t.w && S().hp <= 0) { falls.push(here()); } }
        const wish = labels[0] === PHONE.wake ? PHONE[left[0]] : labels[0] === 'The end' ? (left.length ? 'Try another answer' : 'The end') : pick;
        const at = wish ? labels.findIndex((l) => l.startsWith(wish)) : -1;
        if (at >= 0) want = at; else if (labels[0] === PHONE.wake) throw new Error(`can't answer the phone with: ${wish}`);
        if (labels[0] === PHONE.wake) left.shift();
        for (let k = 0; k < 90 && t.top === top && top.i !== want; k++) await tap('down', 1);
        if (t.top === top) { say(`   > ${labels[want]}`); await tap('a', 2); }
      } else if (top.blanks !== undefined) {
        if (top.closed || !top.answer) { await step(1); continue; }
        const word = CODES[Object.keys(CODES).find((k) => top.lines.join(' ').startsWith(k))];
        if (!word) throw new Error(`no answer for ${top.lines.join(' ')}`);
        t.e.input.typedNext.push(...word); await step(2);
        t.e.input.typedNext.push('Enter'); await step(3);
        say(`   # ${word}`);
      } else if (top.def && top.choosing !== undefined) {
        if (!top.answer || top.closed) { await step(1); continue; }
        if (!top.choosing) { await tap('a'); continue; }
        const i = top.lines.findIndex((l) => l.id === LINES[top.def.title]);
        for (let k = 0; k < 90 && t.top === top && top.i !== i; k++) await tap(top.i < i ? 'down' : 'up', 1);
        if (t.top === top && top.i === i) await tap('a', 2);
      } else if (top !== t.w && n % 3 === 0) await tap('a', 1); else await step(1);
    }
  }

  // ---- finding the way ----
  const mid = () => { const h = t.w.player; return [Math.floor((h.x + 8) / 16), Math.floor((h.y + 11) / 16)]; };
  function info(id, cache) {
    if (cache[id]) return cache[id];
    const W = t.w, room = game.rooms[id], live = W.room === room, art = W.artOf(room), shut = new Set(), one = {}, warps = {}, flag = (k) => F(`${id}/${k}`);
    const add = (x, y, wide) => { shut.add(`${x},${y}`); if (wide) shut.add(`${x + 1},${y}`); };
    for (const v of room.warps || []) if (!v.when || v.when(W.state)) warps[`${v.x},${v.y}`] = v.to;
    if (live) for (const a of W.actors) {
      if (a.dead || a.hidden) continue;
      const x = Math.round(a.x / 16), y = Math.round(a.y / 16);
      if (a.type === 'stairs') warps[`${x},${y}`] = a.to();
      else if (a.oneWay) one[`${x},${y}`] = a.oneWay;
      else if (a.solid && !a.enemy && a !== W.player) add(x, y, a.w > 16);
    } else for (const s of room.actors) {
      if (flag(`${s.mark}/gone`) || (s.when && !s.when(W.state)) || (s.appears && !flag(s.appears))) continue;
      if (s.type === 'stairs') warps[`${s.x},${s.y}`] = s.to();
      else if (s.type === 'oneway') one[`${s.x},${s.y}`] = s.dir;
      else if (FIXED.includes(s.type) || (s.type === 'shutter' && s.opens !== 'clear' && !flag(s.opens) && !COMES_IN[id])) add(s.x, s.y, s.wide);
    }
    const tile = (x, y) => game.tiles[art[y]?.[x]], ground = (x, y) => !!tile(x, y) && !tile(x, y).solid && !shut.has(`${x},${y}`);
    return (cache[id] = { warps, one, ground, gap: (x, y) => !!tile(x, y)?.gap && !shut.has(`${x},${y}`) });
  }
  function plan(goal) {
    const cache = {}, [x, y] = mid(), list = [{ room: here(), x: Math.max(0, Math.min(15, x)), y: Math.max(0, Math.min(11, y)), from: null }], seen = new Set([`${here()} ${x},${y}`]);
    for (const n of list) {
      if (goal(n)) { const out = []; for (let k = n; k; k = k.from) out.unshift(k); return out; }
      const add = (room, tx, ty, dir) => {
        const k = `${room} ${tx},${ty}`;
        if (!room || seen.has(k)) return;
        const i = info(room, cache), only1 = i.one[`${tx},${ty}`];
        if (only1 && only1 !== dir) return;
        // One tile of gap can be crossed on the string, straight ahead.
        if (!i.ground(tx, ty)) {
          const [dx, dy] = DIRS[dir] || [0, 0];
          if (!I('redstring') || room !== n.room || !i.gap(tx, ty) || !i.ground(tx + dx, ty + dy) || !i.ground(n.x, n.y)) return;
          const far = `${room} ${tx + dx},${ty + dy}`;
          if (seen.has(far)) return;
          seen.add(far);
          list.push({ room, x: tx + dx, y: ty + dy, dir, from: { room, x: tx, y: ty, dir, from: n } });
          return;
        }
        seen.add(k); list.push({ room, x: tx, y: ty, dir, from: n });
      };
      const to = info(n.room, cache).warps[`${n.x},${n.y}`];
      if (to && n.from && n.dir !== 'warp') { add(game.maps[to.map].rooms[to.ry || 0][to.rx || 0], to.x, to.y, 'warp'); continue; }
      const { map, rx, ry } = game.spots[n.room], { maze, exit } = game.rooms[n.room];
      for (const d in DIRS) {
        const tx = n.x + DIRS[d][0], ty = n.y + DIRS[d][1];
        if (tx >= 0 && ty >= 0 && tx < 16 && ty < 12) add(n.room, tx, ty, d);
        else if (!maze || d === exit) add(game.maps[map].rooms[ry + Math.floor(ty / 12)]?.[rx + Math.floor(tx / 16)], (tx + 16) % 16, (ty + 12) % 12, d);
      }
    }
    return null;
  }

  // ---- fighting ----
  const sheep = (a) => a.weak?.length === 1 && a.weak[0] === 'flute', mine = (a) => a.enemy && !a.dead && !a.hidden && !a.invincible && !sheep(a);
  const foes = () => t.w.foes().filter((a) => !sheep(a)); // also the ones out of sight for a moment
  const centre = (a) => [a.x + (a.ox || 0) + a.w / 2, a.y + (a.oy || 0) + a.h / 2];
  const facing = (dx, dy) => (Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down');
  async function swat(rad = 24) {
    const h = t.w.player, [x, y] = centre(h);
    if (h.swing || h.knock || !h.weapon()) return false;
    const f = t.w.actors.filter(mine).map((a) => { const [ax, ay] = centre(a); return { dx: ax - x, dy: ay - y, far: Math.hypot(ax - x, ay - y) }; }).filter((q) => q.far < rad).sort((a, b) => a.far - b.far)[0];
    if (!f) return false;
    const ox = Math.abs(f.dx), oy = Math.abs(f.dy);
    if (Math.min(ox, oy) > 7 && roll(5)) { only(ox < oy ? (f.dx < 0 ? 'left' : 'right') : f.dy < 0 ? 'up' : 'down'); await step(2); return true; }
    only(facing(f.dx, f.dy)); await step(1); only(null); await tap('a', 14);
    return true;
  }
  async function clear(id) {
    await room(id);
    await step(4);
    for (let n = 0; n < 5000; n++) {
      if (!t.free) { await settle(); if (here() !== id) return; }
      if (!foes().length) { await step(6); if (!t.free) await settle(); if (!foes().length) return; continue; }
      const [foe] = t.w.actors.filter(mine);
      if (!foe) { await step(6); continue; }
      if (foe.beaten) { await step(20); await tool('airhorn', 60); continue; }
      if (await swat(26)) continue;
      if (roll(5) < 2 && (await swat(110))) continue;
      const [fx, fy] = centre(foe).map((v) => Math.floor(v / 16)), path = plan((q) => q.room === id && Math.abs(q.x - fx) + Math.abs(q.y - fy) <= 1), h = t.w.player;
      if (path?.length > 1 && path[1].room === id && path[1].dir !== 'warp') {
        const wide = !!DIRS[path[1].dir][0], off = wide ? path[0].y * 16 - h.y : path[0].x * 16 - h.x;
        only(Math.abs(off) > 1.6 ? (wide ? (off < 0 ? 'up' : 'down') : off < 0 ? 'left' : 'right') : path[1].dir);
        await step(3);
      } else {
        const [x, y] = centre(h), [ax, ay] = centre(foe);
        only(facing(ax - x, ay - y)); await step(3);
        if (n % 50 === 49) { only(Object.keys(DIRS)[roll(4)]); await step(20); }
      }
    }
    throw new Error(`could not clear ${id}: ${t.w.foes().map((f) => `${f.type} ${f.hp}`)}`);
  }

  // ---- getting about ----
  async function go(goal, what) {
    for (let tries = 0; ; tries++) {
      if (!t.free) { await settle(); if (t.ended) return; }
      const path = plan(goal), shutIn = (id) => game.rooms[id].actors.some((a) => a.type === 'shutter' && a.opens === 'clear') && !F(`${id}/clear`);
      // Came in to look at something, and the doors shut: have the fight, then carry on.
      if (!path && shutIn(here()) && foes().length) { await clear(here()); continue; }
      if (!path) throw new Error(`no way from ${here()} ${mid()} to ${what}`);
      if (path.length === 1) { only(null); return; }
      // Going round in circles past a fight that shuts the doors: have the fight.
      if (tries % 60 === 59) for (const id of [here(), path[Math.min(path.length - 1, 12)].room]) if (shutIn(id)) { await clear(id); break; }
      if (tries > 700) throw new Error(`never got from ${here()} ${mid()} to ${what}`);
      const id = here();
      for (let i = 1; i < path.length && i < 12; i++) {
        const a = path[i - 1], b = path[i];
        if (b.dir === 'warp') {
          only(null); await step(3);
          if (t.w && t.free && here() === id) for (const d of ['down', 'up']) { only(d); await step(14); if (!t.w || here() !== id || !t.free) break; }
          break;
        }
        let ok = false;
        for (let k = 0; k < 60; k++) {
          if (!t.free || here() !== id) break;
          const h = t.w.player, wide = !!DIRS[b.dir][0], off = wide ? a.y * 16 - h.y : a.x * 16 - h.x;
          only(Math.abs(off) > 1.6 ? (wide ? (off < 0 ? 'up' : 'down') : off < 0 ? 'left' : 'right') : b.dir);
          await step(1);
          if (!t.w || here() !== id) break;
          if (b.room === id && a.room === id && Math.abs(h.x - b.x * 16) < 2 && Math.abs(h.y - b.y * 16) < 2) { ok = true; break; }
          if (k % 8 === 7 && (await swat())) break;
        }
        if (!ok) break;
      }
      only(null);
      if (t.w?.slide) await step(38);
    }
  }
  // Walks out of the room by one side, as one turn in a maze.
  async function leave(d) {
    const id = here(), [x, y] = { up: [7, 0], down: [7, 11], left: [0, 5], right: [15, 5] }[d];
    await go((n) => n.room === id && n.x === x && n.y === y, `the ${d} side of ${id}`);
    only(d);
    for (let i = 0; i < 90 && !t.w.slide; i++) await step(1);
    only(null); await step(40);
    if (!t.free) await settle();
  }
  const MAZES = { deepwood: /clearing|bigden/, c_meeting: /c_(after|ink|pond|wall|ante|throne|call)/ };
  async function travel(goal, what) {
    if (!t.free) await settle();
    if (!plan(goal)) {
      for (const id in MAZES) if (MAZES[id].test(what) && plan((n) => n.room === id)) { await go((n) => n.room === id, id); for (const d of game.rooms[id].maze) await leave(d); }
      if (here() === 'isle') await sail('left', 'shore');
    }
    await go(goal, what);
  }
  const room = (id) => travel((n) => n.room === id, id), at = (id, x, y) => travel((n) => n.room === id && n.x === x && n.y === y, `${id} ${x},${y}`);
  async function sail(d, to) {
    await go((n) => n.room === here() && n.x === (d === 'left' ? 1 : 8) && n.y === 6, 'the jetty');
    only(d);
    for (let i = 0; i < 2500 && !(here() === to && !t.w.player.sail && t.free); i++) { if (!t.free && !t.w.slide) await settle(); only(d); await step(1); }
    only(null);
    if (here() !== to) throw new Error(`the swan never got to ${to}`);
  }
  const square = async (x, y) => {
    for (let i = 0; i < 40 && t.free; i++) {
      const h = t.w.player, dx = x * 16 - h.x, dy = y * 16 - h.y;
      if (Math.abs(dx) > 1) only(dx < 0 ? 'left' : 'right'); else if (Math.abs(dy) > 1) only(dy < 0 ? 'up' : 'down'); else break;
      await step(1);
    }
    only(null);
  };
  // Presses A on something, with an option to pick if it asks.
  async function use(id, x, y, wish = null) {
    for (let k = 0; k < 8; k++) {
      await travel((n) => n.room === id && Math.abs(n.x - x) + Math.abs(n.y - y) === 1, `beside ${id} ${x},${y}`);
      if (!t.free || here() !== id) continue;
      if (!t.w.actors.some((a) => !a.dead && !a.hidden && a !== t.w.player && Math.round(a.x / 16) === x && Math.round(a.y / 16) === y)) return; // opened, taken or gone
      const [hx, hy] = mid();
      await square(hx, hy);
      if (!t.free) { await settle(); continue; }
      only(facing(x - hx, y - hy)); await step(2); only(null);
      if (!t.free || !t.w.player.facing()) continue;
      pick = wish;
      try { await tap('a', 2); await settle(); } finally { pick = null; }
      return;
    }
    throw new Error(`nobody at ${id} ${x},${y}`);
  }
  async function tool(id, wait = 20) {
    if (!t.free) await settle();
    if (S().equipped !== id) {
      await tap('start', 3);
      for (let i = 0; i < 40 && S().equipped !== id; i++) await tap('right', 3);
      await tap('start', 3);
      if (S().equipped !== id) throw new Error(`cannot take ${id} in hand`);
    }
    await tap('b', wait); await settle();
  }
  async function push(id, x, y, d, n) {
    const [dx, dy] = DIRS[d];
    await at(id, x - dx, y - dy); await square(x - dx, y - dy);
    const b = t.w.actors.find((a) => a.type === 'block' && Math.round(a.x / 16) === x && Math.round(a.y / 16) === y);
    if (!b) throw new Error(`no block at ${id} ${x},${y}`);
    for (let i = 0; i < 400 && (Math.abs(b.x - (x + dx * n) * 16) > 0.5 || Math.abs(b.y - (y + dy * n) * 16) > 0.5); i++) { if (!t.free) break; only(d); await step(1); }
    only(null); await step(2);
    if (!t.free) await settle();
  }
  const fetch = async (id, x, y, d, got) => {
    for (let k = 0; k < 8 && !got(); k++) { await at(id, x, y); for (let q = 0; q < 60 && t.free && (await swat(70)); q++); await at(id, x, y); await square(x, y); only(d); await step(1); only(null); await tool('saucer', 130); }
  };
  const blast = async (id, x, y, d) => { await at(id, x, y); await square(x, y); only(d); await step(1); only(null); await tool('truth', 4); await at(id, x, y + (d === 'up' ? 3 : -3)); await step(90); };
  const gone = (id, type) => game.rooms[id].actors.filter((a) => a.type === type).every((a) => F(`${id}/${a.mark}/gone`));
  const looted = (id, chest) => F(`${id}/${chest}/looted`), chest = (id, name, x, y, ready = () => true) => [`${id} ${name}`, () => looted(id, name), ready, () => use(id, x, y)];

  // ---- what there is to do: [name, done, ready, do], in story order ----
  const area = [
    ['nothing here', () => F('desert/nothinghere'), () => 1, () => use('desert', 7, 8)],
    ['lockers', () => F('a_lockers/clear'), () => V('area_found'), () => clear('a_lockers')],
    chest('a_lockers', 'areaclip1', 7, 5, () => F('a_lockers/clear')),
    ['memo', () => V('saw_memo'), () => V('area_found'), () => use('a_files', 7, 2)],
    ['password', () => V('lab_open'), () => V('saw_memo'), () => use('a_conv', 9, 1)],
    ['pens', () => F('a_pens/clear'), () => V('saw_memo'), () => clear('a_pens')],
    chest('a_pens', 'saucerchest', 7, 5, () => F('a_pens/clear')),
    ['lab', () => F('a_lab/clear'), () => V('lab_open'), () => clear('a_lab')],
    chest('a_cellar', 'hangarpasschest', 6, 2, () => F('a_lab/clear')),
    ['balloon', () => V('balloon_down'), () => I('hangarkey') && F('a_mess/hangardoor/gone'), () => clear('a_hangar')],
    chest('a_tapes', 'dishchest', 7, 4, () => V('balloon_down')),
    ['out of the area', () => game.spots[here()].map !== 'area', () => I('dish'), () => room('desert')],
  ];
  const moon = [
    ['catering', () => F('m_catering/clear'), () => 1, () => clear('m_catering')],
    chest('m_catering', 'moonclip1', 7, 5, () => F('m_catering/clear')),
    ['lights', () => F('m_lights/switch'), () => F('m_catering/clear'), async () => { await push('m_lights', 10, 7, 'left', 2); await push('m_lights', 8, 7, 'up', 3); }],
    chest('m_lights', 'moonclip2', 12, 5, () => F('m_lights/switch')),
    ['hop', () => V('cue_right'), () => 1, () => use('m_set', 5, 5)],
    ['props', () => F('m_props/clear'), () => V('cue_right'), () => clear('m_props')],
    chest('m_props', 'truthchest', 7, 4, () => F('m_props/clear')),
    ['cheese wall', () => gone('m_cheese', 'crack'), () => I('truth') && F('m_scaffold/cheesedoor/gone'), () => blast('m_cheese', 7, 1, 'up')],
    chest('m_dark', 'megachest', 7, 2, () => I('truth')),
    ['director', () => V('director_down'), () => I('megaphone') && F('m_set/directordoor/gone'), () => clear('m_director')],
    chest('m_edit', 'reelchest', 7, 4, () => V('director_down')),
    ['out of the moon', () => game.spots[here()].map !== 'moon', () => I('reel'), () => room('mesa')],
  ];
  const T = [
    ['records', () => V('records_open'), () => 1, () => use('tellers', 1, 4)],
    ['ledger', () => V('saw_ledger'), () => V('records_open'), () => use('records', 7, 4)],
    ['pen', () => I('pen'), () => V('saw_ledger'), () => use('banklobby', 4, 8)],
    chest('closet', 'clipchest', 7, 4),
    ['boiler', () => F('boiler/clear'), () => I('pen'), () => clear('boiler')],
    chest('boiler', 'flyerchest', 7, 2, () => F('boiler/clear')),
    ['dot', () => V('met_dot'), () => I('flyer'), () => use('garage', 8, 4)],
    ['caller', () => V('num_b'), () => V('met_dot'), () => use('floorb', 8, 10)],
    ['daubers', () => F('daubers/clear'), () => V('met_dot'), () => clear('daubers')],
    chest('daubers', 'loungeclip', 7, 5, () => F('daubers/clear')),
    ['raffle', () => F('raffle/switch'), () => F('daubers/clear'), async () => { await push('raffle', 9, 8, 'left', 1); await push('raffle', 8, 8, 'up', 5); }],
    ['knitting', () => F('knit/clear'), () => F('raffle/switch'), () => clear('knit')],
    chest('knit', 'stringchest', 7, 3, () => F('knit/clear')),
    ['coats', () => V('num_i'), () => I('redstring'), () => use('coats', 3, 4)],
    ['stand', () => V('num_n'), () => F('lobbyb/loungedoor/gone'), () => use('numbers', 4, 3)],
    ['payouts', () => V('num_g'), () => F('lobbyb/loungedoor/gone'), () => use('numbers', 8, 1)],
    ['rehearsal', () => V('num_o'), () => I('redstring') && F('lobbyb/loungedoor/gone'), () => use('backstage', 7, 4)],
    ['bingo', () => V('bingo_open'), () => V('num_b') && V('num_i') && V('num_n') && V('num_g') && V('num_o'), () => use('hallb', 6, 1)],
    ['mrs tadwell', () => V('tadwell_down'), () => V('bingo_open'), () => clear('bossbingo')],
    chest('cashier', 'hangerchest', 7, 5, () => V('tadwell_down')),
    ['out of bingo', () => game.spots[here()].map !== 'bingo', () => I('hanger'), () => room('bingofront')],
    ['red pen', () => I('redpen'), () => I('hanger'), () => use('tellers', 11, 6)],
    ...(first === 'area' ? [...area, ...moon] : [...moon, ...area]).map(([a, b, ready, c]) => [a, b, () => I('hanger') && I('redpen') && ready(), c]),
    ['hill', () => V('tower_hill'), () => I('dish') && I('reel'), async () => { await push('hill', 9, 7, 'left', 2); await push('hill', 7, 7, 'up', 2); }],
    ['golf', () => V('tower_golf'), () => I('dish') && I('reel'), () => clear('golf')],
    ['gas', () => V('tower_gas'), () => I('dish') && I('reel'), async () => { await use('gasshop', 7, 3); await use('gasshop', 11, 6); await use('gas', 11, 3); }],
    ['mesa', () => V('tower_mesa'), () => I('dish') && I('reel'), () => use('mesa', 11, 3)],
    ['bigfoot', () => I('swan'), () => I('dish') && I('reel'), () => use('bigden', 8, 4)],
    ['isle', () => V('tower_isle'), () => I('swan'), async () => { await room('shore'); await sail('right', 'isle'); await use('isle', 9, 4); if (extras) await use('isle', 12, 8); await sail('left', 'shore'); }],
    ['fence', () => V('fence_down'), () => V('towers') === 5, () => room('wires')],
    ['dock', () => F('b_dock/clear'), () => V('fence_down'), () => clear('b_dock')],
    chest('b_dock', 'birdclip1', 7, 5, () => F('b_dock/clear')),
    ['crumb', () => F('b_crumb/birdclip2/gone'), () => V('fence_down'), () => fetch('b_crumb', 4, 5, 'right', () => F('b_crumb/birdclip2/gone'))],
    ['song', () => S().clues.songclue, () => V('fence_down'), () => use('b_feather', 7, 1)],
    ['chorus', () => V('sung_ok'), () => S().clues.songclue && F('b_gate/linedoor/gone'), async () => { for (const [x, y] of [[12, 3], [12, 8], [3, 8], [3, 3]]) await at('b_roost', x, y); }],
    chest('b_roost', 'birdclip3', 7, 6, () => V('sung_ok')),
    ['song wall', () => gone('b_song', 'crack'), () => F('b_eggs/songdoor/gone'), () => blast('b_song', 7, 1, 'up')],
    ['blackout', () => V('power_dead'), () => F('b_eggs/songdoor/gone'), async () => { if (here() !== 'b_duct') { await use('b_charge', 7, 4, 'Pull it'); await room('b_duct'); } await use('b_duct', 2, 3); }],
    ['out of the duct', () => here() !== 'b_duct', () => V('power_dead'), () => room('b_song')],
    ['big pigeon', () => V('pigeon_down'), () => I('nestkey') && F('b_line/bigdoor/gone'), () => clear('b_boss')],
    chest('b_brain', 'brainchest', 7, 4, () => V('pigeon_down')),
    ...(extras ? [
      ['pass', () => V('bus_pass'), () => 1, () => use('apartment', 12, 5)],
      ['bench', () => V('bus_bench'), () => 1, () => use('square', 2, 9)],
      ['driver', () => V('bus_driver'), () => 1, () => use('square', 5, 8)],
      ['space', () => V('bus_space'), () => 1, () => use('bankfront', 11, 10)],
      ['ticket', () => I('ticketstub') || I('gaslamp'), () => 1, () => use('silo', 12, 5)],
      ['gleep', () => I('gaslamp'), () => I('ticketstub'), () => use('giftshop', 11, 7)],
      ['sheldon', () => S().journal.sheldon, () => 1, () => use('edge', 9, 6)],
      ['level hill', () => V('flat_hill'), () => 1, () => use('hill', 13, 9)],
      ['level mesa', () => V('flat_mesa'), () => 1, () => use('mesa', 14, 3)],
      ['level isle', () => V('flat_isle'), () => 1, async () => { await room('shore'); await sail('right', 'isle'); await use('isle', 12, 8); await sail('left', 'shore'); }],
      ['sheldon again', () => I('widehat'), () => V('flat_isle'), () => use('edge', 9, 6)],
      ['larry', () => S().journal.larry, () => 1, () => use('trailer', 8, 4)],
      ['sandwich', () => I('sandwich') || S().journal.larry === 'done', () => 1, () => use('diner', 7, 3)],
      ['larry again', () => S().journal.larry === 'done', () => I('sandwich'), () => use('trailer', 8, 4)],
      ['socks', () => F('socellar/clear'), () => 1, () => clear('socellar')],
      chest('socellar', 'sockheart', 7, 5),
    ].map(([a, b, ready, c]) => [a, b, () => I('brain') && ready(), c]) : []),
    ['broadcast', () => V('broadcast_failed'), () => I('brain'), () => use('garage', 8, 4)],
    ['chain', () => F('banklobby/penopen'), () => V('broadcast_failed'), () => use('banklobby', 4, 8, 'Put it back')],
    ['socks stamp', () => V('stamp_socks'), () => V('pen_back'), () => use('c_socks', 8, 4)],
    ['clocks stamp', () => V('stamp_clocks'), () => V('pen_back'), () => use('c_clocks', 7, 3)],
    ['terms stamp', () => V('stamp_terms'), () => V('pen_back'), () => use('c_terms', 8, 4)],
    ['reception', () => F('c_lobby/stamped'), () => V('stamp_socks') && V('stamp_clocks') && V('stamp_terms'), () => use('c_lobby', 7, 3)],
    ['printer', () => F('c_ink/clear'), () => V('stamps_done'), () => clear('c_ink')],
    chest('c_ink', 'goldchest', 7, 6, () => F('c_ink/clear')),
    ['board', () => V('board_solved'), () => V('stamps_done'), () => use('c_wall', 7, 5)],
    ['croak', () => V('croak_down'), () => V('board_solved'), () => clear('c_throne')],
    ['phone', () => t.ended, () => V('croak_down'), () => use('c_call', 7, 4)],
  ];
  if (from) T.splice(0, T.findIndex((q) => q[0] === from));
  // Any door, once there is something to open it with.
  for (const id in game.rooms) for (const a of game.rooms[id].actors) if (a.type === 'lock' && id !== 'office' && id !== 'vaultb') {
    const { map } = game.spots[id];
    T.unshift([`lock ${id} ${a.x},${a.y}`, () => F(`${id}/${a.mark}/gone`), () => (!from || game.spots[here()].map === map) && (a.needs ? I(a.needs) : S().keyring[map] > 0) && plan((n) => n.room === id && Math.abs(n.x - a.x) + Math.abs(n.y - a.y) === 1), () => use(id, a.x, a.y)]);
  }
  // Everything else there is to press A on.
  const things = Object.keys(game.rooms).filter((id) => game.spots[id]).flatMap((id) => game.rooms[id].actors.filter((a) => ['npc', 'sign', 'chest'].includes(a.type)).map((a) => [id, a]));

  // A fall, or a door that shut, can spoil a plan halfway. Then it's made again from where the hero is now.
  const tried = async (what) => { try { await what(); } catch (e) { if (!/^(no way|nobody at|no block)/.test(e.message)) throw e; out.spoiled++; t.letAll(); if (!t.ended) await settle(); } };

  const frames = {}, out = { seed, ok: false, spoiled: 0, t, log, said, visited, falls, hurts, frames, saves: [], hand: { use, at, room, clear, settle, step, tap, tool, go, plan, mid } };
  try {
    await settle();
    let last = '', same = 0;
    while (!t.ended && !until?.(t, V, I)) {
      const keep = t.slot.read();
      if (keep) out.saves[0] = keep;
      if (wander && V('met_dot') && roll(3)) {
        wander--;
        const [id, a] = things[roll(things.length)];
        // The last phone is for last.
        if (id !== 'c_call' && (!a.when || a.when(S())) && !a.roam && !(id === 'banklobby' && a.x === 4) && plan((n) => n.room === id && Math.abs(n.x - a.x) + Math.abs(n.y - a.y) === 1)) { say(`? ${id} ${a.type} ${a.x},${a.y}`); await tried(() => use(id, a.x, a.y)); continue; }
      }
      const job = T.find((q) => !q[1]() && q[2]());
      if (!job) throw new Error('nothing left to do');
      same = job[0] === last ? same + 1 : 0; last = job[0];
      if (same > 12) throw new Error(`stuck on: ${job[0]}`);
      say(`* ${job[0]}`);
      await tried(job[3]);
      if (!t.ended) { await settle(); if (job[1]()) frames[job[0]] = t.frame; }
    }
    out.ok = true;
  } catch (e) { out.err = e; }
  if (t.w) out.where = `${here()} ${mid()}`;
  out.steps = t.frame;
  return out;
}

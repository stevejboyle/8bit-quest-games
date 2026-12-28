// SPOILERS: plays Dwell Time from start to finish by pressing buttons, in whatever order it is told to.
// It knows the answers and what there is to do, works out its own way there, and says so when nothing is left to do.
import { play } from '8bit-quest-engine/test/play/harness.mjs';
import { upgrade } from '8bit-quest-engine/engine/state.js';
import { gather } from '8bit-quest-engine/quest/compile.js';
import { reader } from '8bit-quest-engine/scripts/files.mjs';
const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
export const files = await gather('main.quest', reader('dwell-time'));
const ANS = { LOCKER: '4473', POSTMARK: 'NUNO', SHEPHERD: 'HARUTO', LEDGER: 'BEATRICE', Twelve: 'SEEYOUMONDAY', SUPPLY: 'SUMMER2026', 'Say the': 'MONDAY' };
const PICK = {
  'OUTBOX: POSTMARK': 'fourth',
  'CALLS HOME, 2 TO 3 AM': 'fridgeline',
  'REGISTERED OWNERS': 'cooker',
  'INBOX: GARY': 'fake',
  'SECURITY TRAINING': 'qc',
};
const loose = [];
process.on('unhandledRejection', (e) => loose.push(e));
class Reset extends Error {} // the page was closed or the hero fell: whatever was being done is off
// `order` is the order to unmask the crew in. `memos` and `report` say which of Vera's memos and Gary's form to look for, `cause` what to
// write down in the end. `refill` keeps the health full. `chaos` is how much goes wrong on the way: falls, closed pages, wild presses.
// `save` carries on from a save, and `jump` from one of the places to jump to. `until` stops it, `saves` collects every save on the way.
export async function run(
  seed,
  {
    refill = true,
    chaos = 0,
    limit = 6e6,
    verbose = false,
    start = null,
    seenText = null,
    mode = { wander: -2000 },
    save = null,
    saves = null,
    order = null,
    memos = null,
    report = null,
    cause = null,
    jump = null,
    until = null,
  } = {},
) {
  let r = Math.imul(seed, 7919) >>> 0;
  const roll = (n) => {
    r = (Math.imul(r, 1103515245) + 12345) >>> 0;
    return (r >>> 16) % n;
  };
  const p = (x) => roll(10000) < x * 10000;
  const t = await play({ files, seed, record: false, start });
  const { game } = t;
  if (save) {
    t.slot.write(save);
    await t.reload();
  }
  const log = [];
  const say = (m) => {
    log.push(m);
    if (verbose) console.log(m);
  };
  const C = { calm: false, reloads: 0, falls: 0, timeouts: 0, titles: 0, pauses: 0, mash: 0, wrong: 0, tasks: 0, fails: 0 };
  const w = () => t.w,
    S = () => t.w.state,
    V = (n) => S().vars[n] || 0;
  let lastRoom = '',
    lastTop = null,
    epoch = 0,
    answers = 0;
  const visited = new Set();
  const check = () => {
    if (loose.length) throw loose.shift();
    const W = t.w;
    if (!W) return;
    const s = W.state,
      h = W.player;
    if (W.room && W.room.id !== lastRoom) {
      lastRoom = W.room.id;
      visited.add(lastRoom);
      say(`@${lastRoom} ${t.frame}`);
    }
    if (!(h.x >= -16 && h.x <= 256 && h.y >= -16 && h.y <= 192)) throw new Error('hero out of the room');
    if (!(s.hp <= s.maxHp && s.hp >= 0 && s.coins >= 0 && Number.isFinite(s.coins))) throw new Error('hearts/coins ' + s.hp + ' ' + s.coins);
    if (refill && s.hp > 0) s.hp = s.maxHp;
    if (s.maxHp > 40) throw new Error('too many hearts ' + s.maxHp);
    if (W.actors.length > 400) throw new Error('actors ' + W.actors.length);
    for (const k in s.items) if (!(s.items[k] > 0)) throw new Error('item ' + k + ' ' + s.items[k]);
    const c = s.countdown;
    if (c && !C.calm && c.left > 200 && p(0.0015 * chaos)) {
      c.left = 1 + roll(120);
      C.timeouts++;
      say('  ~time nearly out');
    }
  };
  const step = async (n = 1) => {
    while (n-- > 0) {
      await t.step();
      check();
      out.each?.();
      if (t.top?.def?.title === 'INCIDENT CLOSED') out.closed = t.top.rows.map((l) => l.text);
      if (t.frame > limit) throw new Error('ran out of time');
    }
  };
  const tap = async (b, n = 2) => {
    t.hold(b);
    await step(1);
    t.let(b);
    await step(n);
  };
  const reload = async () => {
    C.reloads++;
    say('  ~page closed');
    const kept = t.slot.read();
    await t.reload();
    epoch++;
    if (kept) {
      if (JSON.stringify(upgrade(JSON.parse(JSON.stringify(kept)))) !== JSON.stringify(kept)) throw new Error('save changed on opening');
    }
  };
  // Hears everything out until the hero can move. Answers as a player would, sometimes wrongly.
  async function settle() {
    t.letAll();
    let n = 0;
    for (;;) {
      if (t.ended) return;
      if (t.free && n > 1) return;
      if (n++ > 60000) throw new Error('STUCK, never free: ' + t.top?.constructor?.name + ' ' + JSON.stringify(t.snapshot().screens).slice(0, 300));
      if (!C.calm && p(0.0004 * chaos)) {
        await reload();
        continue;
      }
      if (!C.calm && p(0.004 * chaos)) {
        await tap(['a', 'b', 'start', 'up', 'down', 'left', 'right'][roll(7)]);
        continue;
      }
      const top = t.top;
      if (top !== lastTop) {
        lastTop = top;
        if (top.lines && !top.def && top.blanks === undefined) {
          const x = (top.name || '*') + ': ' + top.lines.join(' ');
          say('   ' + x);
          seenText?.add(x);
        }
      }
      if (t.e.fading || t.e.fadeLevel) {
        await step(1);
        continue;
      }
      if (top.items) {
        const L = top.items.map((i) => i.label);
        let want;
        if (L[0] === 'Continue') want = 0;
        else if (L[0] === 'Start') want = 0;
        else if (L[0] === 'Keep my progress') want = 0;
        else if (L[0] === 'Carry on') {
          if (!C.fell) {
            C.fell = true;
            C.falls++;
            epoch++;
          }
          want = !C.calm && p(0.3) ? 1 : 0;
          if (want) C.titles++;
        } else if (L[0] === 'Hidden') want = 0;
        else {
          const good = ['Jack in', 'Pull it', 'Write it now', 'Look at the address', 'Poor', 'Take it', 'Sign it NIGHTJAR'];
          want = roll(L.length);
          if (C.calm || p(0.5)) {
            const g = L.findIndex((l) => good.some((q) => l.startsWith(q)));
            if (g >= 0) want = g;
          }
          if (cause && L.includes(cause)) want = L.indexOf(cause);
          if (C.pick) {
            const g = L.findIndex((l) => l.includes(C.pick));
            if (g >= 0) want = g;
          }
          // the ending is for last
          if (L[0] === 'Write it now' && !C.end) want = 1;
        }
        while (t.top === top && top.i !== want) {
          await tap('down', 1);
          if (n++ > 60000) throw new Error('menu');
        }
        if (t.top === top) {
          say('   > ' + L[want]);
          await tap('a', 2);
        }
        C.fell = false;
        continue;
      }
      if (top.blanks !== undefined) {
        // a code
        if (top.closed || !top.answer) {
          await step(1);
          continue;
        }
        const q = top.lines.join(' '),
          key = Object.keys(ANS).find((k) => q.startsWith(k));
        if (!key) throw new Error('no answer for ' + q);
        const right = C.calm || p(0.7);
        let word = right ? ANS[key] : ['1234', 'WRONG', 'MONDAY', 'NUNOO', 'A'][roll(5)];
        if (top.digits) word = right ? word : String(roll(9999)).padStart(4, '0');
        if (!right) {
          C.wrong++;
          if (p(0.3)) {
            t.e.input.typedNext.push('Escape');
            await step(3);
            continue;
          }
          if (p(0.2) && top.hasBook) {
            top.openBook();
            await step(20);
            await tap('b');
          }
        }
        if (t.top !== top || top.closed) continue;
        t.e.input.typedNext.push(...word);
        await step(2);
        if (t.top !== top || top.closed) continue;
        t.e.input.typedNext.push('Enter');
        await step(3);
        say('   # ' + word);
        continue;
      }
      if (top.def && top.choosing !== undefined) {
        if (!top.answer || top.closed) {
          await step(1);
          continue;
        }
        if (!top.choosing) {
          if (p(0.2)) await tap('down');
          else await tap(p(0.5) ? 'b' : 'a');
          continue;
        }
        const id = PICK[top.def.title];
        if (!id) throw new Error('no pick ' + top.def.title);
        let i = top.lines.findIndex((l) => l.id === id);
        if (!C.calm && !p(0.6)) i = roll(top.lines.length + 1);
        if (i >= top.lines.length) {
          await tap('b');
          continue;
        }
        for (let k = 0; k < 60 && t.top === top && top.i !== i; k++) await tap(top.i < i ? 'down' : 'up', 1);
        if (t.top === top && top.i === i) await tap('a', 2);
        continue;
      }
      if (top.page !== undefined && top.turnTo) {
        await tap('start', 2);
        continue;
      } // pause screen
      if (top !== t.w && n % 3 === 0) await tap('a', 1);
      else await step(1);
    }
  }
  const mid = () => {
    const h = t.w.player;
    return [Math.floor((h.x + 8) / 16), Math.floor((h.y + 11) / 16)];
  };
  const FIX = ['npc', 'sign', 'chest', 'lock', 'crack', 'block', 'statue', 'bush'];
  function info(id, cache) {
    if (cache[id]) return cache[id];
    const W = t.w,
      room = game.rooms[id],
      live = W.room === room,
      art = W.artOf(room),
      shut = new Set(),
      one = {},
      warps = {};
    const flag = (k) => W.flag(`@${id}/${k}`),
      add = (x, y, wide) => {
        shut.add(x + ',' + y);
        if (wide) shut.add(x + 1 + ',' + y);
      };
    for (const v of room.warps || []) if (!v.when || v.when(W.state)) warps[v.x + ',' + v.y] = v.to;
    if (live)
      for (const a of W.actors) {
        if (a.dead || a.hidden) continue;
        const x = Math.round(a.x / 16),
          y = Math.round(a.y / 16);
        if (a.type === 'stairs') warps[x + ',' + y] = a.to();
        else if (a.oneWay) one[x + ',' + y] = a.oneWay;
        else if (a.solid && !a.enemy && a !== W.player) add(x, y, a.w > 16);
      }
    else
      for (const s of room.actors) {
        if (flag(s.mark + '/gone') || (s.when && !s.when(W.state)) || (s.appears && !flag(s.appears))) continue;
        if (s.type === 'stairs') warps[s.x + ',' + s.y] = s.to();
        else if (s.type === 'oneway') one[s.x + ',' + s.y] = s.dir;
        else if (FIX.includes(s.type) || (s.type === 'shutter' && id === 'postoffice')) add(s.x, s.y, s.wide);
      }
    return (cache[id] = {
      id,
      warps,
      one,
      art,
      open: (x, y) => {
        const k = game.tiles[art[y]?.[x]];
        return !!k && !k.solid && !shut.has(x + ',' + y);
      },
    });
  }
  function plan(goal) {
    const cache = {},
      [x, y] = mid(),
      id = t.w.room.id,
      list = [{ room: id, x: Math.max(0, Math.min(15, x)), y: Math.max(0, Math.min(11, y)), from: null }],
      seen = new Set([`${id} ${x},${y}`]);
    for (const n of list) {
      if (goal(n)) {
        const out = [];
        for (let k = n; k; k = k.from) out.unshift(k);
        return out;
      }
      const add = (room, tx, ty, dir) => {
        const k = `${room} ${tx},${ty}`;
        if (!room || seen.has(k)) return;
        const i = info(room, cache);
        if (!i.open(tx, ty)) return;
        const o = i.one[tx + ',' + ty];
        if (o && o !== dir) return;
        seen.add(k);
        list.push({ room, x: tx, y: ty, dir, from: n });
      };
      const i = info(n.room, cache),
        to = i.warps[n.x + ',' + n.y];
      if (to && n.from && n.dir !== 'warp') {
        add(game.maps[to.map].rooms[to.ry || 0][to.rx || 0], to.x, to.y, 'warp');
        continue;
      }
      const { map, rx, ry } = game.spots[n.room];
      for (const d in DIRS) {
        const tx = n.x + DIRS[d][0],
          ty = n.y + DIRS[d][1];
        if (tx >= 0 && ty >= 0 && tx < 16 && ty < 12) add(n.room, tx, ty, d);
        else if (n.room !== 'pines' || d === 'down')
          add(game.maps[map].rooms[ry + Math.floor(ty / 12)]?.[rx + Math.floor(tx / 16)], (tx + 16) % 16, (ty + 12) % 12, d);
      }
    }
    return null;
  }
  const F = (k) => t.w.flag('@' + k),
    I = (k) => !!S().items[k];
  const only = (b) => {
    for (const d in DIRS) if (d !== b) t.let(d);
    if (b) t.hold(b);
  };
  const mine = (a) => a.enemy && !a.dead && !a.hidden && !a.invincible;
  const centre = (a) => [a.x + (a.ox || 0) + a.w / 2, a.y + (a.oy || 0) + a.h / 2];
  const facing = (dx, dy) => (Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down');
  async function swat(rad = 24) {
    const h = t.w.player,
      [x, y] = centre(h);
    if (h.swing || h.knock || !h.weapon()) return false;
    const f = t.w.actors
      .filter(mine)
      .map((a) => {
        const [ax, ay] = centre(a);
        return { dx: ax - x, dy: ay - y, far: Math.hypot(ax - x, ay - y) };
      })
      .filter((q) => q.far < rad)
      .sort((a, b) => a.far - b.far)[0];
    if (!f) return false;
    const ox = Math.abs(f.dx),
      oy = Math.abs(f.dy);
    if (Math.min(ox, oy) > 7 && !p(0.2)) {
      only(ox < oy ? (f.dx < 0 ? 'left' : 'right') : f.dy < 0 ? 'up' : 'down');
      await step(2);
      return true;
    }
    only(facing(f.dx, f.dy));
    await step(1);
    only(null);
    await tap('a', 14);
    return true;
  }
  // Something goes wrong now and then while the hero is free.
  async function trouble() {
    if (C.calm || !t.free) return;
    if (p(0.0012 * chaos)) {
      await reload();
      throw new Reset();
    }
    if (p(0.001 * chaos)) {
      say('  ~falls');
      S().hp = 0;
      C.falls++;
      C.fell = true;
      epoch++;
      await settle();
      throw new Reset();
    }
    if (p(0.002 * chaos)) {
      C.pauses++;
      await tap('start', 2);
      for (let i = roll(9); i > 0; i--) await tap(['up', 'down', 'left', 'right'][roll(4)], 1);
      if (p(0.5) && t.top.page) await tap('a', 2);
      if (p(0.3)) {
        await reload();
        throw new Reset();
      }
      if (t.top.page) await tap('start', 2);
    }
    if (p(0.002 * chaos)) {
      C.mash++;
      for (let i = 0; i < 30; i++) {
        if (roll(3)) t.letAll();
        t.hold(['up', 'down', 'left', 'right', 'a', 'b', 'a', 'b'][roll(8)]);
        await step(1 + roll(12));
        if (t.ended) break;
      }
      t.letAll();
      const e = epoch;
      await settle();
      if (e !== epoch) throw new Reset();
    }
  }
  async function go(goal, what) {
    const e = epoch;
    let tries = 0;
    for (;;) {
      if (!t.free) {
        await settle();
        if (t.ended) return;
        if (e !== epoch) throw new Reset();
      }
      const path = plan(goal);
      if (!path) throw new Error(`no way from ${t.w.room.id} ${mid()} to ${what}`);
      if (path.length === 1) {
        only(null);
        return;
      }
      if (tries++ > 700) throw new Error(`SLOW: never got from ${t.w.room.id} ${mid()} to ${what}`);
      const room = t.w.room.id;
      for (let i = 1; i < path.length && i < 12; i++) {
        const a = path[i - 1],
          b = path[i];
        if (b.dir === 'warp') {
          only(null);
          await step(3);
          if (t.w && t.free && t.w.room.id === room) {
            for (const d of ['down', 'up']) {
              only(d);
              await step(14);
              if (t.w?.room.id !== room || !t.free) break;
            }
          }
          break;
        }
        let ok = false;
        for (let k = 0; k < 60; k++) {
          if (!t.free || t.w.room.id !== room) break;
          const h = t.w.player,
            horiz = !!DIRS[b.dir][0],
            off = horiz ? a.y * 16 - h.y : a.x * 16 - h.x;
          if (Math.abs(off) > 1.6) only(horiz ? (off < 0 ? 'up' : 'down') : off < 0 ? 'left' : 'right');
          else only(b.dir);
          await step(1);
          if (!t.w || t.w.room.id !== room) break;
          if (b.room === room && a.room === room && Math.abs(h.x - b.x * 16) < 2 && Math.abs(h.y - b.y * 16) < 2) {
            ok = true;
            break;
          }
          if (k % 8 === 7 && (await swat())) break;
        }
        await trouble();
        if (!ok) break;
      }
      only(null);
      if (t.w?.slide) await step(38);
    }
  }
  const NE = ['pinetop', 'darkpines', 'smartlane', 'hedge'];
  let crossing = false;
  async function travel(goal, what) {
    if (
      V('ward_open') &&
      I('restore') &&
      !crossing &&
      !plan(goal) &&
      !['corridor', 'closet', 'monday'].includes(t.w.room.id) &&
      /corridor|closet|monday/.test(what)
    ) {
      crossing = true;
      try {
        await travel((n) => n.room === 'records', 'records');
        for (let i = 0; i < 9 && t.w.room.id === 'records' && !plan((n) => n.room === 'corridor'); i++) {
          let best = mid()[0];
          for (let x = best; x < 14; x++) if (plan((n) => n.room === 'records' && n.x === x && !n.from?.warp)) best = x;
          await go((n) => n.room === 'records' && n.x === best, 'records ' + best);
          await flip();
        }
        await go((n) => n.room === 'corridor', 'corridor');
      } finally {
        crossing = false;
      }
    }
    if (t.w.room && !plan(goal) && !NE.includes(t.w.room.id) && plan((n) => n.room === 'pines')) {
      await go((n) => n.room === 'pines', 'pines');
      for (const [d, x, y] of [
        ['up', 7, 0],
        ['up', 7, 0],
        ['right', 15, 5],
        ['left', 0, 5],
        ['up', 7, 0],
      ]) {
        await go((n) => n.room === 'pines' && n.x === x && n.y === y, 'edge of the pines');
        only(d);
        for (let i = 0; i < 60 && !t.w.slide; i++) await step(1);
        only(null);
        await step(40);
        if (!t.free) await settle();
      }
    }
    await go(goal, what);
  }
  const room = (id) => travel((n) => n.room === id, id),
    at = (id, x, y) => travel((n) => n.room === id && n.x === x && n.y === y, `${id} ${x},${y}`);
  const square = async (x, y) => {
    for (let i = 0; i < 40 && t.free; i++) {
      const h = t.w.player,
        dx = x * 16 - h.x,
        dy = y * 16 - h.y;
      if (Math.abs(dx) > 1) only(dx < 0 ? 'left' : 'right');
      else if (Math.abs(dy) > 1) only(dy < 0 ? 'up' : 'down');
      else break;
      await step(1);
    }
    only(null);
  };
  async function use(id, x, y) {
    for (let k = 0; k < 6; k++) {
      await travel((n) => n.room === id && Math.abs(n.x - x) + Math.abs(n.y - y) === 1, `beside ${id} ${x},${y}`);
      if (!t.free || t.w.room.id !== id) continue;
      const [hx, hy] = mid();
      await square(hx, hy);
      if (!t.free) {
        await settle();
        continue;
      }
      const d = facing(x - hx, y - hy);
      only(d);
      await step(2);
      only(null);
      if (!t.free) continue;
      const ta = t.w.player.facing();
      if (!ta) continue;
      const e = epoch;
      await tap('a', 2);
      await settle();
      if (e !== epoch) throw new Reset();
      return;
    }
    throw new Error(`nobody at ${id} ${x},${y}`);
  }
  async function equip(id) {
    if (S().equipped === id) return;
    await tap('start', 3);
    for (let i = 0; i < 40 && S().equipped !== id; i++) await tap('right', 3);
    await tap('start', 3);
    if (S().equipped !== id) throw new Error('cannot take ' + id + ' in hand');
  }
  async function tool(id, wait = 20) {
    if (!S().items[id]) throw new Error('no ' + id);
    if (!t.free) await settle();
    await equip(id);
    const e = epoch;
    await tap('b', wait);
    await settle();
    if (e !== epoch) throw new Reset();
  }
  async function clear(id) {
    await room(id);
    for (let n = 0; n < 4000; n++) {
      if (!t.free) {
        await settle();
        if (t.w.room.id !== id) throw new Reset();
      }
      if (!t.w.foes().length) return;
      if (await swat(26)) continue;
      if (p(0.4) && (await swat(110))) continue;
      const f = t.w.actors.filter(mine)[0];
      if (!f) {
        await step(6);
        continue;
      }
      const down = f.beaten;
      if (down && S().items.restore) {
        await tool('restore', 90);
        continue;
      }
      const [fx, fy] = centre(f).map((v) => Math.floor(v / 16)),
        path = plan((n) => n.room === id && Math.abs(n.x - fx) + Math.abs(n.y - fy) <= 1);
      if (path && path.length > 1 && path[1].room === id && path[1].dir !== 'warp') {
        only(path[1].dir);
        const h = t.w.player,
          hz = !!DIRS[path[1].dir][0],
          off = hz ? path[0].y * 16 - h.y : path[0].x * 16 - h.x;
        if (Math.abs(off) > 1.6) only(hz ? (off < 0 ? 'up' : 'down') : off < 0 ? 'left' : 'right');
        await step(3);
      } else {
        const h = t.w.player,
          [x, y] = centre(h),
          [ax, ay] = centre(f);
        only(facing(ax - x, ay - y));
        await step(3);
        if (t.w.room?.id !== id) return;
        if (n % 50 === 49) {
          only(['up', 'down', 'left', 'right'][roll(4)]);
          await step(20);
        }
      }
      await trouble();
    }
    throw new Error('SLOW: could not clear ' + id + ' ' + t.w.foes().map((f) => f.type + f.hp + (f.hidden ? 'h' : '')));
  }
  const flip = () => tool('restore', 84);
  const fetch = async (id, x, y, d, got) => {
    for (let k = 0; k < 6 && !got(); k++) {
      await at(id, x, y);
      for (let q = 0; q < 60 && t.free && t.w.room.id === id && (await swat(70)); q++);
      if (!t.free) await settle();
      await at(id, x, y);
      await square(x, y);
      only(d);
      await step(1);
      only(null);
      await tool('ping', 120);
      await settle();
    }
  };

  // Whether it's this one's turn, going by `order`.
  const turn = (k) => !order || order.slice(0, order.indexOf(k)).every((o) => V(o + '_done'));
  const wants = (n) => memos?.includes(n);
  // [name, done, ready, do]
  const T = [
    ['weapon', () => I('killcmd'), () => 1, () => use('flat', 5, 4)],
    ['note', () => V('read_note'), () => 1, () => use('flat', 11, 3)],
    ['fake mail', () => S().clues.sender, () => 1, () => use('accounts', 4, 4)],
    ['gary', () => V('gary_desk'), () => 1, () => use('accounts', 5, 5)],
    [
      'jack in',
      () => game.spots[t.w.room.id].map !== 'city' && game.spots[t.w.room.id].map !== 'inside',
      () => S().clues.sender && (I('killcmd') || I('killnine')),
      async () => {
        C.pick = 'Jack in';
        try {
          await use(...(p(0.5) ? ['flat', 11, 3] : ['machine', 7, 4]));
        } finally {
          C.pick = null;
        }
      },
    ],
    ['archive', () => V('read_alert'), () => V('chapter') >= 2, () => use('flat', 11, 3)],
    ['parcel', () => F('parcels/p3/looted'), () => 1, () => use('parcels', 9, 4)],
    ['locker', () => V('locker_open'), () => 1, () => use('slots', 11, 4)],
    ['sniffer', () => I('sniffer'), () => V('locker_open'), () => use('slots', 7, 4)],
    ['mailbags', () => F('mailbags/clear'), () => 1, () => clear('mailbags')],
    ['outbox', () => V('saw_senders'), () => 1, () => use('drafts', 7, 3)],
    ['outchest', () => F('drafts/outchest/looted'), () => V('saw_senders'), () => use('drafts', 11, 5)],
    ['scales', () => F('scales/clear'), () => 1, () => clear('scales')],
    [
      'sorting key',
      () => I('postkey'),
      () => I('sniffer'),
      async () => {
        await room('darkmail');
        if (!t.w.lit) await tool('sniffer');
        C.pick = 'Take it';
        try {
          await use('darkmail', 13, 6);
        } finally {
          C.pick = null;
        }
      },
    ],
    [
      'veras',
      () => V('post_found'),
      () => I('postkey') && turn('post'),
      async () => {
        C.pick = 'Got you';
        try {
          await use('boss1', 9, 3);
        } finally {
          C.pick = null;
        }
      },
    ],
    ['postmark boss', () => V('post_beaten'), () => V('post_found'), () => clear('boss1')],
    ['NUNO', () => V('post_named'), () => V('post_beaten'), () => use('postdesk', 7, 5)],
    ['out of post', () => V('post_done'), () => V('post_named'), () => room('postoffice')],
    ['patch', () => I('patch'), () => 1, () => use('clearing', 11, 4)],
    ['sentry', () => V('sentry_ok'), () => I('sniffer'), () => use('darkpines', 3, 5)],
    ['beat', () => V('knows_fridge'), () => 1, () => use('study', 11, 3)],
    ['studychest', () => F('study/studychest/looted'), () => V('knows_fridge'), () => use('study', 7, 5)],
    ['fridge', () => F('kitchen/clear'), () => 1, () => clear('kitchen')],
    ['ping', () => I('ping'), () => F('kitchen/clear'), () => use('kitchen', 7, 5)],
    ['pantry', () => F('pantry/pantrykey/gone'), () => I('ping'), () => fetch('pantry', 9, 5, 'left', () => F('pantry/pantrykey/gone'))],
    ['housekey', () => I('housekey'), () => 1, () => at('dining', 13, 5)],
    ['owners', () => V('saw_owner'), () => 1, () => use('laundry', 7, 2)],
    ['laundrykey', () => F('laundry/laundrykey/looted'), () => 1, () => use('laundry', 12, 9)],
    [
      'flock',
      () => V('flock_down'),
      () => I('housekey') && turn('home'),
      async () => {
        for (let i = 0; i < 4 && !V('flock_down'); i++) {
          await clear('living');
          await step(30);
          await settle();
        }
      },
    ],
    ['HARUTO', () => V('home_named'), () => V('flock_down'), () => use('den', 7, 5)],
    ['out of home', () => V('home_done'), () => V('home_named'), () => room('smartlane')],
    ['bankkey', () => I('bankkey'), () => I('ping'), () => fetch('market', 10, 4, 'right', () => I('bankkey'))],
    [
      'survey',
      () => V('surveyed'),
      () => 1,
      async () => {
        C.pick = 'Poor';
        try {
          await use('survey', 7, 3);
        } finally {
          C.pick = null;
        }
      },
    ],
    ['coins', () => F('coinroom/clear'), () => 1, () => clear('coinroom')],
    ['coinkey', () => F('coinroom/coinkey/looted'), () => F('coinroom/clear'), () => use('coinroom', 6, 7)],
    ['restore', () => I('restore'), () => 1, () => use('vaultl', 12, 5)],
    ['leave vault', () => V('vault_done'), () => I('restore') && t.w.room.id === 'vaultl', () => flip()],
    [
      'cross audit',
      () => I('vaultkey'),
      () => I('restore'),
      async () => {
        await room('audit');
        if (mid()[0] > 12) {
          await at('audit', 13, 5);
        }
        // scramble/restore through the four walls, whichever way they are now
        for (let i = 0; i < 12 && t.w.room.id === 'audit'; i++) {
          const q = plan((n) => n.room === 'waiting');
          if (q) {
            await go((n) => n.room === 'waiting', 'waiting');
            break;
          }
          let best = mid()[0];
          for (let x = best; x > 0; x--) if (plan((n) => n.room === 'audit' && n.x === x)) best = x;
          await at('audit', best, 5).catch((e) => {
            if (e instanceof Reset) throw e;
          });
          await flip();
        }
        for (let i = 0; i < 4 && !I('vaultkey'); i++) {
          if (plan((n) => n.room === 'waiting' && n.x === 3 && n.y === 5)) await at('waiting', 3, 5);
          else {
            await at('waiting', 7, 5);
            await flip();
          }
        }
      },
    ],
    ['invoice a', () => V('saw_beat') || V('saw_rice'), () => t.w.room.id === 'waiting', () => use('waiting', 8, 2)],
    [
      'invoice b',
      () => V('knows_beatrice'),
      () => t.w.room.id === 'waiting',
      async () => {
        await use('waiting', 8, 2);
        await flip();
        await use('waiting', 8, 2);
      },
    ],
    [
      'leave audit',
      () => !['waiting', 'audit'].includes(t.w.room.id),
      () => 1,
      async () => {
        for (let i = 0; i < 14; i++) {
          if (plan((n) => n.room === 'hall3')) {
            await go((n) => n.room === 'hall3', 'hall3');
            return;
          }
          const id = t.w.room.id;
          if (id === 'waiting') {
            const q = plan((n) => n.room === 'audit');
            if (q) {
              await go((n) => n.room === 'audit', 'audit');
              continue;
            }
            await flip();
            continue;
          }
          let best = mid()[0];
          for (let x = best; x < 16; x++) if (plan((n) => n.room === 'audit' && n.x === x)) best = x;
          await at('audit', best, 5).catch((e) => {
            if (e instanceof Reset) throw e;
          });
          await flip();
        }
      },
    ],
    ['ledger boss', () => V('ledger_beaten'), () => I('vaultkey') && I('restore') && turn('count'), () => clear('boss3')],
    ['BEATRICE', () => V('count_named'), () => V('ledger_beaten'), () => use('desk3', 7, 5)],
    ['out of count', () => V('count_done'), () => V('count_named'), () => room('island')],
    [
      'backups',
      () => V('backups_awake'),
      () => I('restore'),
      async () => {
        await room('backups');
        await flip();
      },
    ],
    ['gate', () => V('core_open'), () => V('backups_awake') && V('chapter') >= 4, () => use('gatehouse', 9, 3)],
    ['blanket', () => V('ward_open') && F('ward/wardopen'), () => V('core_open'), () => use('ward', 11, 8)],
    [
      'letter',
      () => V('saw_letter') && F('records/letterread'),
      () => V('ward_open'),
      async () => {
        for (let i = 0; i < 8 && !F('records/letterread'); i++) {
          if (plan((n) => n.room === 'records' && n.x === 13 && n.y === 5)) {
            await use('records', 13, 4);
            continue;
          }
          await room('records');
          let best = mid()[0];
          for (let x = best; x < 13; x++) if (plan((n) => n.room === 'records' && n.x === x)) best = x;
          await travel((n) => n.room === 'records' && n.x === best, 'records ' + best);
          await flip();
        }
      },
    ],
    ['badge', () => I('porterbadge'), () => V('saw_letter') && I('ping'), () => fetch('corridor', 7, 5, 'up', () => I('porterbadge'))],
    ['closet', () => V('closet_open') && F('corridor/closetopen'), () => I('porterbadge'), () => use('corridor', 14, 4)],
    [
      'truth',
      () => V('found_truth'),
      () => V('closet_open'),
      async () => {
        await room('closet');
        await flip();
      },
    ],
    ['memo 1', () => V('memo_one'), () => wants('memo_one'), () => use('diner', 2, 9)],
    ['memo 2', () => V('memo_two'), () => wants('memo_two'), () => use('accounts', 1, 1)],
    ['memo 3', () => V('memo_three'), () => wants('memo_three') && V('ledger_beaten'), () => use('strong', 11, 5)],
    [
      'memo 4',
      () => V('memo_four'),
      () => wants('memo_four') && V('ward_open'),
      async () => {
        for (let i = 0; i < 8 && !V('memo_four'); i++) {
          if (plan((n) => n.room === 'records' && Math.abs(n.x - 14) + Math.abs(n.y - 7) === 1)) {
            await use('records', 14, 7);
            continue;
          }
          await room('records');
          let best = mid()[0];
          for (let x = best; x < 14; x++) if (plan((n) => n.room === 'records' && n.x === x)) best = x;
          await travel((n) => n.room === 'records' && n.x === best, 'records ' + best);
          await flip();
        }
      },
    ],
    ["Gary's form", () => V('read_report'), () => report && V('found_truth'), () => use('closet', 3, 8)],
    ['monday', () => V('monday_down'), () => V('found_truth') && (!memos || memos.every((m) => V(m))) && (!report || V('read_report')), () => clear('monday')],
    ['escape', () => V('core_done'), () => V('monday_down'), () => at('intake', 7, 10)],
    [
      'report',
      () => S().at && game.spots[t.w.room.id].map === 'dawn',
      () => V('core_done'),
      async () => {
        C.end = true;
        C.pick = 'Write it now';
        try {
          await use('machine', 7, 4);
        } finally {
          C.pick = null;
          C.end = false;
        }
      },
    ],
    ['the end', () => t.ended, () => game.spots[t.w.room.id].map === 'dawn', () => use('breakfast', 7, 5)],
  ];
  for (const id in game.rooms)
    for (const a of game.rooms[id].actors)
      if (a.type === 'lock')
        T.splice(6, 0, [
          `lock ${id} ${a.x},${a.y}`,
          () => F(`${id}/${a.mark}/gone`),
          () => (a.needs ? I(a.needs) : I('root') || S().keyring[game.spots[id].map] > 0),
          () => use(id, a.x, a.y),
        ]);
  // Everything else there is to press A on, or walk into.
  const things = [];
  for (const id in game.rooms) {
    if (!game.spots[id]) continue;
    for (const a of game.rooms[id].actors) if (['npc', 'sign', 'chest', 'lock', 'sale', 'treasure'].includes(a.type)) things.push([id, a]);
  }
  const isSolid = (a) => !['sale', 'treasure'].includes(a.type);
  const attempt = async (name, fn, quietly) => {
    if (saves) {
      const k = t.slot.read(),
        j = JSON.stringify(k);
      if (k && saves.at(-1) !== j) saves.push(j);
    }
    C.tasks++;
    try {
      say(`* ${name}`);
      await fn();
      if (!t.ended) await settle();
      return true;
    } catch (e) {
      if (e instanceof Reset) {
        t.letAll();
        if (!t.ended) await settle();
        return false;
      }
      if (/^(no way|nobody at|no [a-z])/.test(e.message)) {
        C.fails++;
        t.letAll();
        if (!t.free && !t.ended) await settle();
        return false;
      }
      if (/^SLOW/.test(e.message)) {
        say('!! ' + e.message);
        C.slow = (C.slow || 0) + 1;
        (C.slows ||= []).push(e.message);
        t.letAll();
        if (!t.free && !t.ended) await settle();
        return false;
      }
      throw e;
    }
  };
  // Developer mode on the title, the list of places, and developer mode off again so that blows count. All by buttons.
  const CODE = ['up', 'b', 'b', 'b', 'down', 'start'];
  async function blow() {
    for (const b of CODE) await tap(b, 2);
    if (!t.top.glitch) throw new Error('the code did nothing');
    await t.until(() => t.top.t > 81, 120, 'the notice');
    await tap('b', 2);
  }
  async function jumpTo(i) {
    await t.until(() => t.top.items, 300, 'the title');
    await blow();
    if (!t.e.dev) throw new Error('developer mode did not come on');
    await t.until(() => t.top.items?.some((o) => (o.label ?? o) === 'Jump to...'), 60, 'the way to the list');
    const pick = async (n) => {
      for (let k = 0; k < 60 && t.top.i !== n; k++) await tap('down', 2);
      await tap('a', 2);
    };
    await pick(t.top.items.findIndex((o) => (o.label ?? o) === 'Jump to...'));
    await t.until(() => t.top.items?.length === game.jumps.length, 60, 'the list');
    await pick(i);
    await t.until(() => t.w && !t.e.fading && !t.e.fadeLevel, 300, 'the place');
    out.jumped = JSON.parse(JSON.stringify({ room: t.w.room.id, at: mid(), state: t.w.state }));
    await settle();
    await tap('start', 3);
    await blow();
    if (t.e.dev) throw new Error('developer mode did not go off');
    for (let k = 0; k < 5 && t.top.page !== undefined; k++) await tap('start', 3);
  }
  // Does whatever is left to do, until `stop` says so or the story ends.
  async function goOn(stop = null) {
    const wander = mode?.wander ?? 20 + roll(120);
    let k = 0;
    while (!t.ended && k < 4000) {
      for (const d of ['post_done', 'home_done', 'count_done', 'core_open', 'monday_down', 'core_done', 'report_due'])
        if (V(d))
          out.frames[d] ??= {
            step: t.frame,
            played: S().frames,
            falls: C.falls,
            chapter: V('chapter'),
            evidence: Object.keys(S().clues).length,
            keys: JSON.stringify(S().keyring),
          };
      if (stop?.(t, V, I)) return;
      k++;
      C.calm = k > wander + 1500;
      C.end = false;
      const open = T.filter((q) => !q[1]() && q[2]());
      if (!C.calm && p(k < wander ? 0.55 : 0.08)) {
        const [id, a] = things[roll(things.length)];
        await attempt(`try ${id} ${a.type} ${a.x},${a.y}`, () => (isSolid(a) ? use(id, a.x, a.y) : at(id, a.x, a.y)));
        continue;
      }
      if (!open.length) throw new Error('SOFTLOCK? nothing left to do');
      // Random order, and in the end strictly in order.
      const before = JSON.stringify([S().vars, S().items, S().flags]);
      if (!C.calm) {
        const q = open[roll(open.length)];
        await attempt(q[0], q[3]);
        continue;
      }
      let moved = false;
      for (let pass = 0; pass < 4 && !moved && !t.ended; pass++)
        for (const q of T) {
          if (t.ended) break;
          if (q[1]() || !q[2]()) continue;
          await attempt(q[0], q[3]);
          if (t.ended || q[1]()) {
            moved = true;
            break;
          }
        }
      if (!moved && !t.ended) throw new Error('SOFTLOCK? open: ' + T.filter((q) => !q[1]() && q[2]()).map((q) => q[0]));
    }
  }
  const out = {
    seed,
    ok: false,
    C,
    visited,
    log,
    t,
    frames: {},
    hand: { goOn, use, at, room, plan, settle, travel, clear, tool, tap, step, only, square, swat, mid, reload },
  };
  try {
    if (jump !== null) await jumpTo(jump);
    out.start = JSON.parse(JSON.stringify({ room: t.w?.room?.id, at: t.w && mid(), state: t.w?.state ?? null }));
    await settle();
    await goOn(until);
    if (until && !t.ended) {
      out.ok = true;
      out.steps = t.frame;
      return out;
    }
    if (!t.ended) throw new Error('did not finish, in ' + t.w.room.id);
    out.ok = true;
    out.steps = t.frame;
  } catch (e) {
    out.err = e;
    out.where = t.w && { room: t.w.room?.id, at: mid(), vars: S().vars, items: S().items, frame: t.frame };
    out.t = t;
  }
  return out;
}

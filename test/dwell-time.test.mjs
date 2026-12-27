// Dwell Time. SPOILERS: this checks the answers to its puzzles.
import test from 'node:test';
import assert from 'node:assert/strict';
import { gather, compile } from '8bit-quest-engine/quest/compile.js';
import { reader } from '8bit-quest-engine/scripts/files.mjs';
import { addScreens } from '8bit-quest-engine/engine/screens.js';
import { play } from '8bit-quest-engine/test/play/harness.mjs';
import { pilot } from '8bit-quest-engine/test/play/pilot.mjs';

const files = await gather('main.quest', reader('dwell-time')), all = Object.values(files).join('\n');
const fakeEngine = () => ({ dev: true, audio: { play() {}, effect() {} }, input: {}, scenes: [], push(s) { this.scenes.push(s); }, replaceAll(s) { this.scenes = [s]; } });

test('compiles without warnings', () => {
  const { game, warnings } = compile(files);
  assert.deepEqual(warnings, []);
  assert.equal(game.title, 'Dwell Time');
  assert.ok(game.autosave && game.clock);
});

test('every puzzle still adds up to its answer', () => {
  const answer = (word) => assert.ok(all.includes(`answer "${word}"`), `an answer: ${word}`);
  // The fake senders, in the order of the outbox, spell a name.
  const senders = [...files['post.quest'].matchAll(/^ {2}"\d From (\w+)/gm)].slice(0, 4).map((m) => m[1][0]).join('');
  assert.equal(senders, 'NUNO'); answer(senders);
  // The one gadget that isn't stolen names its owner.
  const home = files['home.quest'], [, mine] = home.match(/"([A-Z ]+?) +mine"/), [, owner] = home.match(new RegExp(`"${mine} +([A-Z]+) `));
  assert.equal(owner, 'HARUTO'); answer(owner);
  // The two halves of the author.
  const halves = [...files['count.quest'].matchAll(/"Author: +#*([A-Z]+)#*"/g)].map((m) => m[1]).join('');
  assert.equal(halves, 'BEATRICE'); answer(halves);
  // Three steps back.
  const [, sign] = files['wire.quest'].match(/"([A-Z]+)\. Three steps back/);
  const back = [...sign].map((c) => String.fromCharCode((c.charCodeAt(0) - 65 + 23) % 26 + 65)).join('');
  assert.equal(back, 'MONDAY'); answer(back);
  // The one number missing from the log.
  const log = [...files['post.quest'].matchAll(/^ {2}"(44\d\d) /gm)].map((m) => +m[1]);
  const missing = log.slice(1).flatMap((n, i) => (n - log[i] > 1 ? [n - 1] : []));
  assert.deepEqual(missing, [4473]); answer('4473');
  // The route on paper is the route through the trees.
  assert.match(files['wire.quest'], /room pines maze=up,up,right,left,up /);
  assert.match(files['case.quest'], /1 {2}up\\n2 {2}up\\n3 {2}\* timed out\\n4 {2}left\\n5 {2}up/);
  // The last password is the three pieces, in order.
  const pieces = [...files['case.quest'].matchAll(/Password, part \d: (\w+)/g)].map((m) => m[1]).join('');
  assert.equal(pieces, 'SEEYOUMONDAY'); answer(pieces);
});

test('every place to jump to works, builds on the ones before, and is never saved', async () => {
  const written = [], engine = fakeEngine(), game = addScreens(engine, compile(files).game, { read: () => null, write: (s) => written.push(s) });
  game.install();
  for (let i = 0; i < game.jumps.length; i++) {
    await game.jumpTo(i);
    const w = engine.scenes[0];
    assert.equal(w.blocked(w.player, w.player.x, w.player.y), false, game.jumps[i].label);
    assert.equal(game.save(w), false);
  }
  const { items, vars } = engine.scenes[0].state;
  assert.ok(items.sniffer && items.ping && items.restore && vars.core_done);
  assert.equal(vars.chapter, 4);
  assert.equal(written.length, 0);
});

test('each dungeon has at least as many small keys as small locks', () => {
  const { game } = compile(files);
  for (const id of ['post', 'home', 'count', 'core']) {
    const rooms = game.maps[id].rooms.flat().filter(Boolean).map((r) => game.rooms[r]);
    const locks = rooms.flatMap((r) => r.actors.filter((a) => a.type === 'lock' && (!a.needs || a.needs === 'creds'))).length / 2; // one on each side of a door
    const given = files[`${id}.quest`].match(/(chest|treasure) \d+ \d+ creds|give creds/g)?.length || 0;
    assert.ok(given >= locks, `${id}: ${given} keys for ${locks} locks`);
  }
});

test('a front door keeps its own hours, and there is another way in the rest of the time', () => {
  const { game } = compile(files);
  for (const [room, inside, way] of [['smartlane', 'porch', 'hedge'], ['island', 'lobby3', 'island'], ['postoffice', 'counter', 'postoffice']]) {
    const door = game.rooms[room].warps.find((w) => w.when);
    assert.ok(door, `${room} has hours`);
    assert.ok(game.rooms[way].warps.length > (room === way ? 2 : 0), `another way into ${inside}`);
  }
});

test('time running out in an escape never costs the evidence', async () => {
  const { game } = compile(files);
  for (const [scene, map] of [['post_traced', 'counter'], ['home_traced', 'porch'], ['count_traced', 'lobby3'], ['monday_traced', 'intake']]) {
    const text = all.slice(all.indexOf(`scene ${scene}\n`)).split('\n\n')[0];
    assert.match(text, new RegExp(`warp ${map} `));
    assert.doesNotMatch(text, /^ +(clear|take (?!coin))/m);
    assert.ok(game.rooms[map]);
  }
});

// Finishing the third dungeon before the second once left the keypad shut for good.
test('the last gate opens whichever order the hackers were unmasked in', () => {
  const { game } = compile(files);
  const wire = files['wire.quest'], gate = wire.slice(wire.indexOf('scene gate_code'), wire.indexOf('room rampart'));
  assert.doesNotMatch(gate, /chapter/);
  for (const name of ['post_named', 'home_named', 'count_named']) assert.ok(gate.includes(name));
  assert.match(wire, /set chapter = 1 \+ post_done \+ home_done \+ count_done/);
  assert.equal(wire.match(/set chapter/g).length, 1);
  assert.ok(game.rooms.gatehouse);
});

// Nothing used to say so on screen, and the report was hard to find.
test('after the escape the game says to write the report, and where', () => {
  const { game } = compile(files), city = files['city.quest'], part = (a) => city.slice(city.indexOf(a)).split('\n\n')[0];
  assert.match(part('room machine'), /on enter when core_done and not report_due/);
  assert.match(files['phone.quest'], /incident report\."\n.*computer right there in the server room/);
  for (const scene of ['scene home_computer', 'scene front_desk']) assert.match(part(scene), /if core_done\n.*server room/i);
  assert.ok(game.rooms.machine);
});

// ---- played on the real engine, without a browser ----

const allClues = Object.fromEntries(['sender', 'postmark', 'garypass'].map((c) => [c, true]));
// Starts in a room with the given state, and hears out whatever happens there. `said` collects every word that is shown.
// `choose` picks from each list in turn, by words in its options. With nothing left to choose, it takes the first.
async function visit(room, x, y, state = {}, ...choose) {
  const t = await play({ files, keep: false, start: { ...JSON.parse(JSON.stringify({ ...state, at: undefined, checkpoint: undefined, entrance: undefined })), room, x, y } }), p = pilot(t), said = [];
  let last = null;
  t.said = said;
  t.hear = async () => {
    t.letAll();
    for (let i = 0; i < 9000; i++) {
      const { top } = t;
      if (i > 2 && (t.free || t.ended)) return said.join('\n');
      if (top !== last) { last = top; if (top.lines && !top.choosing && !top.def) said.push(`${top.name ? `${top.name}: ` : ''}${top.lines.join(' ')}`); if (top.def?.lines) said.push(`[${top.def.title}]\n${top.rows.map((r) => r.text).join('\n')}`); }
      if (top.items && choose.length) {
        const i2 = top.items.findIndex((o) => o.label.includes(choose[0]));
        if (i2 >= 0) { if (top.i !== i2) { await t.tap('down', 2); continue; } if (top.done && !t.e.fading) { choose.shift(); await t.tap('a', 2); continue; } }
      }
      if (top.blanks !== undefined) await t.tap('b', 2); // backs out of a code
      else if (top !== t.w && i % 3 === 0) await t.tap('a'); else await t.step();
    }
    throw new Error('Nobody stopped talking.');
  };
  t.use = async (...at) => { const spot = await p.beside(room, ...at); await p.face(room, spot.x, spot.y, spot.dir); said.length = 0; await t.tap('a'); return t.hear(); };
  t.v = (name) => t.w.state.vars[name] || 0;
  await t.hear();
  return t;
}

test('the first jump starts like a new game: five hearts, chapter 1, the clock held, and the way to the first dungeon', async () => {
  const engine = fakeEngine(), game = addScreens(engine, compile(files).game, { read: () => null, write() {} });
  game.install();
  await game.jumpTo(0);
  const { state } = engine.scenes[0];
  assert.deepEqual([state.maxHp, state.hp, state.vars.chapter, state.clockStopped], [10, 10, 1, true]);
  const t = await visit('loopback', 7, 6, state);
  assert.match(await t.use(11, 8), /Dead Letter Office\? West/);
});

test('each memo counts once, and the fourth finishes the quest', async () => {
  const flags = ['memo_one', 'memo_two', 'memo_three', 'memo_four'], places = { memo_one: ['diner', 3, 8, 2, 9], memo_two: ['accounts', 2, 3, 1, 1], memo_three: ['strong', 11, 7, 11, 5], memo_four: ['records', 13, 6, 14, 7] };
  for (const flag of flags) {
    const [room, x, y, ...at] = places[flag];
    // With no others found, then with the other three.
    for (const others of [[], flags.filter((f) => f !== flag)]) {
      const t = await visit(room, x, y, { vars: { memos: others.length, ...Object.fromEntries(others.map((f) => [f, 1])) }, journal: others.length ? { memos: 'open' } : {}, clues: others.length ? { memo: true } : {} });
      for (let again = 0; again < 2; again++) {
        await t.use(...at);
        assert.deepEqual([flag, t.v('memos'), t.w.state.journal.memos, t.w.state.clues.memo], [flag, others.length + 1, others.length === 3 ? 'done' : 'open', true]);
      }
    }
  }
});

test('Gary is reset once for each time he is locked out, in any order', async () => {
  // His inbox before a word with him, then a call, then his desk.
  let t = await visit('returns', 7, 9, { items: { killcmd: 1 }, clues: { sender: true } });
  assert.deepEqual([t.v('resets'), t.w.state.journal.gary, t.w.state.clues.garypass], [1, 'open', true]);
  const { vars, journal, clues } = t.w.state;
  t = await visit('accounts', 6, 9, { vars: { ...vars, chapter: 2 }, journal, clues });
  assert.doesNotMatch(await t.use(5, 5), /Is this about the email/);
  assert.equal(t.v('resets'), 2);
  await t.use(5, 5);
  assert.equal(t.v('resets'), 2);
  // The closet door rings him only if he hasn't rung already.
  t = await visit('corridor', 13, 6, { items: { killcmd: 1, porterbadge: 1 }, vars: { ...t.w.state.vars, gary_toasters: 1 }, journal, clues });
  assert.equal(t.v('resets'), 4);
  assert.match(t.said.join(' '), /hasn't got an exclamation mark/);
  assert.doesNotMatch(await t.use(14, 4), /Gary again/);
  assert.equal(t.v('resets'), 4);
});

test('progress saved before 1.0.1 has its resets and memos put right', async () => {
  const old = (gary, met, more = {}) => visit('flat', 7, 7, { vars: { chapter: 1, vera_called: 1, gary, ...more }, journal: met ? { gary: 'open' } : {} });
  for (const [gary, met, resets, more] of [[0, false, 0], [1, true, 1], [2, true, 2], [2, false, 1], [3, true, 3], [2, true, 3, { flock_met: 1 }], [4, true, 4], [4, false, 3]]) {
    const t = await old(gary, met, more);
    assert.deepEqual([t.v('resets'), t.v('gary'), t.w.state.journal.gary], [resets, 0, gary ? 'open' : undefined], `gary ${gary}, met ${met}`);
  }
  // Without going through one of those rooms first: the old number is read before the new call is added.
  let t = await visit('returns', 7, 9, { items: { killcmd: 1 }, vars: { gary: 1 }, journal: { gary: 'open' } });
  assert.equal(t.v('resets'), 2);
  t = await visit('outside', 6, 5, { vars: { memos: 4, memo_one: 1, memo_two: 1, memo_three: 1, memo_four: 1 }, journal: { memos: 'open' } });
  assert.equal(t.w.state.journal.memos, 'done');
});

test('nobody goes onto the Wire without a weapon, and either one will do', async () => {
  const ready = { vars: { vera_called: 1, read_note: 1, chapter: 1 }, clues: allClues };
  for (const [room, x, y, ...at] of [['flat', 11, 5, 11, 3], ['machine', 7, 6, 7, 4]]) {
    for (const items of [{}, { killcmd: 1 }, { killnine: 1 }]) {
      const t = await visit(room, x, y, { ...ready, items }, 'Jack in'), words = await t.use(...at), armed = Object.keys(items).length > 0;
      assert.equal(t.w.room.id, armed ? 'loopback' : room);
      assert.equal(/still in its box/.test(words), !armed);
    }
  }
});

test('Vera, Daemon and the journal only send you to what is left, in every order', async () => {
  const parts = { post: 'Dead Letter Office', home: "Shepherd's out past", count: 'Counting House is down' }, quests = { post: 'postmark', home: 'shepherd', count: 'ledger' };
  for (const order of [['post', 'home', 'count'], ['post', 'count', 'home'], ['home', 'post', 'count'], ['home', 'count', 'post'], ['count', 'post', 'home'], ['count', 'home', 'post']]) {
    let journal = { postmark: 'open' };
    const vars = { vera_called: 1, read_alert: 1, sentry_ok: 1 };
    for (const [i, name] of order.entries()) {
      vars[`${name}_done`] = 1; vars[`${name}_named`] = 1; vars.chapter = i + 2; journal[quests[name]] = 'done';
      const left = order.slice(i + 1), night = await visit('flat', 7, 7, { vars: { ...vars }, journal, items: { killcmd: 1 } });
      journal = { ...night.w.state.journal };
      Object.assign(vars, night.w.state.vars);
      const words = night.said.join(' ');
      if (i === 0) assert.match(words, name === 'home' ? /Ledger, isn't it/ : /Shepherd, isn't it/);
      for (const l of left) if (i === 1) assert.equal(journal[quests[l]], 'open', `${order}: ${l} is in the journal`);
      const said = await (await visit('loopback', 11, 6, { vars, journal, items: { killcmd: 1 } })).use(11, 8);
      for (const [key, text] of Object.entries(parts)) if (!left.includes(key)) assert.ok(!said.includes(text), `${order}, night ${i + 2}: Daemon says ${said}`);
      if (left.length) assert.ok(left.some((l) => said.includes(parts[l])), said); else assert.match(said, /Cold Storage/);
    }
  }
});

test('the report and the ending follow what was found', async () => {
  const names = ['memo_one', 'memo_two', 'memo_three', 'memo_four'], causes = ['Vera Lindqvist', 'Those who said no', 'Both, in full'];
  const done = { post_done: 1, home_done: 1, count_done: 1, monday_down: 1, core_done: 1, report_due: 1, found_truth: 1, saw_letter: 1, chapter: 4, gary_lobby: 1, gary_toasters: 1, gary_closet: 1, resets: 3 };
  for (const cause of causes) for (const memos of [0, 3, 4]) for (const read of [0, 1]) {
    const where = `${cause}, ${memos} memos, report ${read ? 'read' : 'unread'}`;
    const vars = { ...done, ...(read && { read_report: 1 }), ...Object.fromEntries(names.slice(0, memos).map((n) => [n, 1])) };
    const start = { vars, journal: { monday: 'open', gary: 'open', ...(memos && { memos: memos === 4 ? 'done' : 'open' }) }, clues: allClues };
    let t = await visit('machine', 7, 6, start, 'Write it now', cause);
    const report = await t.use(7, 4);
    assert.equal(t.w.room.id, 'outside', where);
    assert.equal(report.includes('Memo, 3 years ago'), memos > 0, where);
    assert.equal(report.includes('Memo, 211 days ago'), memos === 4, where);
    assert.equal(report.includes('attach all four'), memos === 4, where);
    assert.equal(report.includes("Gary's form"), !!read, where);
    assert.equal(report.includes('GARY, ACCOUNTING'), !!read, where);
    const morning = t.w.state;
    t = await visit('outside', 5, 8, morning);
    const gary = await t.use(3, 8);
    assert.equal(gary.includes('READ MY REPORT'), !!read, where);
    assert.match(gary, /soup soup soup soup/);
    assert.equal(t.w.state.journal.gary, 'done', where);
    t = await visit('breakfast', 7, 8, t.w.state);
    const end = await t.use(7, 5);
    assert.ok(t.ended, where);
    assert.equal(end.includes("closing the old accounts today"), memos === 4, where);
    assert.equal(end.includes('what you found of my memos'), memos === 3, where);
    const summary = end.slice(end.indexOf('[INCIDENT CLOSED]')).replace(/\s+/g, ' ');
    for (const line of ['211 days', 'Crew stopped: 4 of 4', `memos: ${memos} of 4`, 'resets: 3', 'Evidence found: 3 of 12', `Root cause: ${cause} Printer:`]) assert.ok(summary.includes(line), `${where}: ${line} in ${summary}`);
  }
});

test('the closing summary counts every clue there is', () => {
  const { game } = compile(files), ending = files['ending.quest'], sums = ending.match(/set evidence = .*/g).join(' ');
  const counted = [...sums.matchAll(/clue (\w+)/g)].map((m) => m[1]).sort();
  assert.deepEqual(counted, Object.keys(game.clues).sort());
  assert.ok(ending.includes(`{evidence} of ${counted.length}`));
});

// ---- found by playing it in odd orders ----
test('the ransom note sends you to Accounting only if you still have to go there', async () => {
  const words = async (state) => (await visit('flat', 11, 5, { ...state, vars: { vera_called: 1, called_two: 1, ...state.vars } }, 'Leave it')).use(11, 3);
  assert.match(await words({ vars: { chapter: 1 } }), /LONG WEEKEND[^]*You can start where it started/);
  const late = await words({ vars: { chapter: 2 }, clues: allClues });
  assert.match(late, /LONG WEEKEND/); assert.doesNotMatch(late, /You can start where it started/); assert.match(late, /ALERT ARCHIVE/);
  const after = await words({ vars: { chapter: 4, called_three: 1, called_four: 1, core_done: 1, read_alert: 1 }, clues: allClues });
  assert.match(after, /INCIDENT REPORT DUE/); assert.doesNotMatch(after, /always strike on a holiday/);
});

test('a false Vera is gone once she is found out, and Postmark is still there', async () => {
  const t = await visit('boss1', 7, 8, { items: { killcmd: 1, postkey: 1 }, vars: { chapter: 1 } }, 'Got you');
  t.w.state.hp = t.w.state.maxHp = 40;
  assert.match(await t.use(3, 4), /cloud of spam/);
  assert.deepEqual(['vera1', 'vera2', 'vera3', 'vera4'].map((id) => !!t.tagged(id)), [false, true, true, true]);
});

test('no jump leaves you locked in, and what was solved opens again when used', async () => {
  const engine = fakeEngine(), game = addScreens(engine, compile(files).game, { read: () => null, write() {} });
  game.install();
  const jump = async (label) => { await game.jumpTo(game.jumps.findIndex((j) => j.label === label)); return engine.scenes[0].state; };
  for (const [label, dungeon] of [['The four Veras', 'post'], ['Ledger', 'count']]) assert.equal((await jump(label)).keyring[dungeon], 2, label);
  const monday = await jump('Monday');
  for (const [room, x, y, at, event] of [['ward', 11, 7, [11, 8], 'wardopen'], ['records', 13, 5, [13, 4], 'letterread'], ['corridor', 14, 5, [14, 4], 'closetopen']]) {
    const t = await visit(room, x, y, monday);
    await t.use(...at);
    assert.ok(t.w.flag(`@${room}/${event}`), event);
  }
});

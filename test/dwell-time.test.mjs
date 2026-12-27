// Dwell Time. SPOILERS: this checks the answers to its puzzles.
import test from 'node:test';
import assert from 'node:assert/strict';
import { gather, compile } from '8bit-quest-engine/quest/compile.js';
import { reader } from '8bit-quest-engine/scripts/files.mjs';
import { addScreens } from '8bit-quest-engine/engine/screens.js';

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
  const pieces = [...files['case.quest'].matchAll(/Password, part \d:\\n(\w+)/g)].map((m) => m[1]).join('');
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

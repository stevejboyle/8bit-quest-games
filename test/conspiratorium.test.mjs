// The Conspiratorium. SPOILERS: this checks the answers to its puzzles, and plays it to the end.
import test from 'node:test';
import assert from 'node:assert/strict';
import { compile } from '8bit-quest-engine/quest/compile.js';
import { addScreens } from '8bit-quest-engine/engine/screens.js';
import { entries } from '8bit-quest-engine/engine/journal.js';
import { play } from '8bit-quest-engine/test/play/harness.mjs';
import { files, run } from './routes/clerk.mjs';

const all = Object.values(files).join('\n'), copy = (v) => JSON.parse(JSON.stringify(v));
const answers = (word) => assert.ok(all.includes(`answer "${word}"`), `an answer: ${word}`);
const played = async (seed, options) => { const o = await run(seed, options); assert.ok(o.ok, `${o.err?.message} (seed ${seed}, in ${o.where})\n${o.log.slice(-8).join('\n')}`); return o; };

test('compiles without warnings', () => {
  const { game, warnings } = compile(files);
  assert.deepEqual(warnings, []);
  assert.equal(game.title, 'The Conspiratorium');
  assert.ok(game.autosave);
});

test('every puzzle still adds up to its answer', () => {
  // The code to Records is when Mr. Hopkins has lunch.
  const [, h, m] = files['bank.quest'].match(/at lunch from (\d+):(\d+)/);
  answers(h + m);
  // One number for each letter, and the middle one is free.
  const bingo = files['bingo.quest'], number = { SEVEN: 7, ONE: 1, TWO: 2 };
  const code = [number[bingo.match(/B\.\.\. (\w+)!/)[1]], number[bingo.match(/I-(ONE)!/)[1]], 0, bingo.match(/lucky number: G-(\d)/)[1], number[bingo.match(/O-(TWO)!/)[1]]].join('');
  assert.equal(code, '71052'); answers(code);
  answers(files['indoors.quest'].match(/NOT HIM SINCE (\d+)/)[1]);
  // The big clock is an hour ahead of Mrs. Tadwell.
  const [, hour, minute] = files['bank.quest'].match(/It's (\d+):(\d+)\. Here she comes/);
  answers(`${+hour + 1}${minute}`);
  // The letters found with each clue about the Croak, in order.
  const cased = files['case.quest'], croak = ['with a (T) and an (R)', '4th letters:\\\\n(A) (I)', '5th letter: (N)', 'left:\\\\n(E) (E)'].flatMap((r) => cased.match(new RegExp(r)).slice(1)).join('');
  assert.equal(croak, 'TRAINEE'); answers(croak);
  // The ways through the woods and out of the meeting are the ones on paper.
  const way = (room, words) => assert.equal(all.match(new RegExp(`room ${room} .*maze=(\\S+)`))[1], words.toLowerCase().replaceAll(' ', ''));
  way('deepwood', cased.match(/crop circle, he goes:\\n([A-Z, ]+)\./)[1]);
  way('c_meeting', cased.match(/leave a meeting:\\n([A-Z, ]+)\./)[1]);
  // The song on the note is the order of the perches.
  assert.match(files['birds.quest'], /TEST SONG.*COO, CAW, TWEET, HONK/);
  const perch = Object.fromEntries([...files['birds.quest'].matchAll(/sign (\d+) (\d+) "(COO|CAW|TWEET|HONK)"/g)].map(([, x, y, word]) => [word, `${x} ${+y < 6 ? +y + 1 : +y - 1}`]));
  const order = [...files['birds.quest'].matchAll(/on step (\d+ \d+) when not sung_ok/g)].map((s) => s[1]);
  assert.deepEqual(['COO', 'CAW', 'TWEET', 'HONK'].map((w) => perch[w]), order);
});

test('no puzzle shows more or fewer blanks than its answer has', () => {
  const asked = [...all.matchAll(/^( *)code "([^"]*)"(.*)\n((?:\1 .*\n)*)/gm)];
  assert.equal(asked.length, 7);
  for (const [, , text, options, body] of asked) {
    const right = body.match(/answer "([^"]*)"/)[1], shown = [options.match(/(?:length|digits)=(\d+)/)?.[1], text.match(/_+/)?.[0].length];
    for (const n of shown) if (n !== undefined) assert.equal(+n, right.length, text);
  }
});

test('each dungeon has a Paper Clip for each of its plain locks', () => {
  const { game } = compile(files);
  for (const [id, file] of [['bingo', 'bingo'], ['area', 'area'], ['moon', 'moon'], ['birds', 'birds']]) {
    const locks = game.maps[id].rooms.flat().filter(Boolean).flatMap((r) => game.rooms[r].actors.filter((a) => a.type === 'lock' && !a.needs)).length / 2; // one on each side of a door
    const clips = files[`${file}.quest`].match(/^ {2}(chest|treasure) \d+ \d+ smallclip/gm).length;
    assert.ok(clips >= Math.ceil(locks), `${id}: ${clips} clips for ${locks} locks`);
  }
});

test('it can be played to the end, with every answer to the last phone call', async () => {
  const o = await played(1, { extras: true, endings: ['wake', 'call', 'car'] });
  assert.equal(o.t.w.state.vars.seen_wake + o.t.w.state.vars.seen_call + o.t.w.state.vars.seen_car, 3);
  for (const words of ['Will I need a robe?', 'THANK YOU FOR HOLDING. IT IS ALL I EVER WANTED TO SAY.', "I don't have a car.", 'SENIOR TRAINEE']) assert.ok([...o.said].some((s) => s.includes(words)), words);
  assert.equal(o.t.slot.read().journal.wake, 'done');
  // The horn that finishes the last two bosses is never told that nobody needed it.
  assert.ok(![...o.said].some((s) => s.includes('HOOOONK')));
});

test('a game finished before 1.0.2 marks "Wake up the world" done when it is opened', async () => {
  for (const [seen, room] of [['seen_wake', 'e_world'], ['seen_wake', 'e_stars'], ['seen_call', 'e_call'], ['seen_car', 'e_car'], ['seen_wake', 'c_call']]) {
    const t = await play({ files, record: false, start: { room, x: 7, y: 8, vars: { croak_down: 1, met_warren: 1, [seen]: 1 }, journal: { wake: 'open' } } });
    await t.step(60);
    assert.equal(t.w.state.journal.wake, 'done', room);
  }
});

test('the journal says what to do next, and how far along it is', () => {
  const { game } = compile(files), note = (id, vars, ...items) => entries(game, { vars, items: Object.fromEntries(items.map((i) => [i, 1])), journal: { [id]: 'open' } })[0].lines.join(' ');
  assert.match(note('parts', { parts: 0 }), /0 of 4.*bingo hall/);
  assert.match(note('parts', { parts: 1 }, 'hanger'), /1 of 4.*Area 52/);
  assert.match(note('parts', { parts: 3 }, 'hanger', 'dish', 'reel'), /3 of 4.*Bird Works/);
  assert.match(note('parts', { parts: 4 }, 'hanger', 'dish', 'reel', 'brain'), /Dot's garage/);
  assert.match(note('towers', {}), /hill/);
  assert.match(note('towers', { towers: 4, tower_hill: 1, tower_golf: 1, tower_gas: 1, tower_isle: 1 }), /Off: 4.*mesa/);
  assert.match(note('stamps', { stamp_socks: 1 }), /have 1.*Daylight/);
  assert.match(note('stamps', { stamp_socks: 1, stamp_clocks: 1, stamp_terms: 1 }), /Reception/);
  assert.match(note('sheldon', { flat_mesa: 1, flat_isle: 1 }), /2 of 3.*hill in town/);
  assert.match(note('sheldon', { flat_hill: 1, flat_mesa: 1, flat_isle: 1 }), /back to Sheldon/);
});

test('nobody is shut in behind the live fence at Bird Works', async () => {
  const items = { goldpen: 1, gaslamp: 1, redstring: 1 }, live = (t) => t.w.artOf(t.w.room)[8].includes('Z');
  for (const [x, y] of [[4, 10], [6, 10]]) {
    const { t, hand } = await run(1, { start: { room: 'b_song', x, y, dir: 'up', hp: 20, maxHp: 20, items }, until: () => true });
    await hand.settle();
    assert.ok(live(t));
    assert.ok(!hand.plan((n) => n.y === 7), 'the fence is shut');
    await hand.use('b_song', x, 9);
    assert.ok(!live(t));
    assert.ok(t.w.state.countdown);
    assert.ok(hand.plan((n) => n.y === 7), 'the fence is open');
  }
  // The breaker's minute can still be running when the plugs are pulled, on a second trip down the stairs.
  const { t, hand } = await run(1, { start: { room: 'b_duct', x: 3, y: 4, hp: 20, maxHp: 20, items, flags: { '@b_duct/on enter once': true }, countdown: { left: 1200, full: 2400, label: 'POWER', then: 'power_back' } }, until: () => true });
  await hand.use('b_duct', 2, 3);
  assert.equal(t.w.state.vars.power_dead, 1);
  assert.equal(t.w.state.countdown, undefined);
  await hand.room('b_song');
  assert.ok(!live(t));
});

// What is left to do first after each jump.
const NEXT = {
  "Dot's garage": 'dot', 'The bingo hall': 'caller', 'Mrs. Tadwell': 'bingo', 'The Outskirts': 'nothing here', 'Area 52': 'nothing here', 'The weather balloon': 'balloon',
  'The Moon': 'catering', 'The Director': 'director', 'Five giant Gs': 'hill', 'Bird Works': 'dock', 'The Big Pigeon': 'big pigeon', 'The broadcast': 'broadcast',
  'The Conspiratorium': 'chain', 'The meeting': 'reception', 'The Grand Croak': 'croak', 'The phone': 'phone',
};
test('from every place to jump to, the game can be finished', async () => {
  const written = [], engine = { dev: true, audio: { play() {}, effect() {} }, input: {}, scenes: [], push(s) { this.scenes.push(s); }, replaceAll(s) { this.scenes = [s]; } };
  const game = addScreens(engine, compile(files).game, { read: () => null, write: (s) => written.push(s) });
  game.install();
  for (let i = 0; i < game.jumps.length; i++) {
    await game.jumpTo(i);
    const w = engine.scenes[0], { label } = game.jumps[i];
    assert.equal(w.blocked(w.player, w.player.x, w.player.y), false, label);
    const { at, checkpoint, entrance, ...state } = copy(w.state);
    const o = await run(i + 1, { start: { ...state, room: w.room.id, x: at.x, y: at.y }, from: NEXT[label], endings: label === 'The phone' ? ['car'] : ['wake'] });
    assert.ok(o.ok, `${label}: ${o.err?.message}, in ${o.where}\n${o.log.slice(-6).join('\n')}`);
  }
  assert.equal(written.length, 0);
});

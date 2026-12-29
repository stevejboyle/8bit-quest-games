// Carlucci's, SPOILERS: this checks the answers, and plays it to every ending.
import test from 'node:test';
import assert from 'node:assert/strict';
import { compile } from '8bit-quest-engine/quest/compile.js';
import { files, gumshoe, actOne, actTwo, actThree, verdict } from './routes/gumshoe.mjs';

const all = Object.values(files).join('\n'), EXTRAS = ['extra_sal', 'extra_vivian', 'extra_dominic', 'extra_paulie'];

test('compiles without warnings', () => {
  const { game, warnings } = compile(files);
  assert.deepEqual(warnings, []);
  assert.equal(game.title, "Carlucci's");
});

test('the answers are where the game says they are', () => {
  const number = files['rooms.quest'].match(/sign 5 5 "CARLUCCI'S\. (\d+) Mulberry/)[1];
  assert.ok(all.includes(`answer "${number}"`));
  assert.ok(files['rooms.quest'].includes(`MATCHBOOKS`.toLowerCase()) && files['rooms.quest'].includes(`${number} MULBERRY`));
  const lady = files['rooms.quest'].match(/baby on her knee\. (\w+) CARLUCCI/)[1];
  assert.ok(all.includes(`answer "${lady}"`));
});

test('all four acts can be played to the end, and careful questions earn all the extras', async () => {
  for (const seed of [1, 2, 3]) {
    const g = await actOne({ seed });
    assert.equal(g.here(), 'c_floor');
    assert.equal(g.state().vars.broke, 4);
    for (const e of EXTRAS) assert.equal(g.state().vars[e], 1, e);
    assert.ok(!g.state().vars.wrongs);
    await actTwo(g);
    await actThree(g);
    assert.ok(!g.t.ended);
    await g.leave('up'); await g.use(10, 5); await g.leave('down');
    await verdict(g, 'It was someone here', 'Nonna Rosa', "The Don's last page", 'The tin, NOT SUGAR', 'The dumbwaiter', 'The truth', "That's how it ended");
    assert.ok(g.t.ended);
    assert.equal(g.t.slot.read().vars.ending, 1);
    assert.equal(g.t.slot.read().vars.act3_done, 1); assert.equal(g.t.slot.read().vars.cleared, 4);
    const s = g.t.slot.read();
    assert.equal(s.vars.act2_done, 1); assert.equal(s.vars.poems, 3); assert.equal(s.journal.admirer, 'done');
  }
});

test('wrong guesses lose the extras, and nobody gets stuck', async () => {
  const g = await actOne({ wrong: true, alley: false });
  assert.equal(g.state().vars.broke, 4); assert.equal(g.state().vars.wrongs, 8);
  for (const e of EXTRAS) assert.ok(!g.state().vars[e], e);
  await actTwo(g, { careless: true, poems: false });
  await actThree(g, { careless: true });
  await verdict(g, 'It was Moretti', 'It was Moretti', "That's how it ended");
  assert.ok(g.t.ended);
});

test('a game saved at the end of the old Act One carries on into Act Two', async () => {
  const vars = { don_dead: 1, act1_done: 1, broke: 4, broke_sal: 1, sal_ok: 1, broke_paulie: 1, broke_vivian: 1, broke_dominic: 1, paulie_moved: 1, fed: 1 };
  const g = await gumshoe({ start: { room: 'landing', x: 7, y: 9, vars, items: { umbrella: 1, lighter: 1, cellarkey: 1 }, journal: { killer: 'open' } } });
  await g.use(7, 0);
  assert.equal(g.here(), 'c_floor');
  await actTwo(g, { poems: false });
  assert.equal(g.state().vars.act2_done, 1);
});

test('a game saved at the end of the old Act Two carries on into Act Three, and the hatch opens once', async () => {
  const vars = { don_dead: 1, act1_done: 1, act2_done: 1, saw_office: 1, safe_open: 1, panel_open: 1, broke: 4, broke_sal: 1, broke_paulie: 1, broke_vivian: 1, broke_dominic: 1, paulie_moved: 1, fed: 1 };
  const g = await gumshoe({ start: { room: 'v_office', x: 14, y: 5, dir: 'left', vars, items: { umbrella: 1, slugger: 1, lighter: 1 }, clues: { letter: 1 }, flags: { '@v_office/on enter once': true } } });
  await actThree(g);
  assert.equal(g.state().vars.act3_done, 1);
  assert.equal(g.said.filter((s) => s.includes('ACT THREE.')).length, 1);
});

test('things left in the tunnels can be fetched later', async () => {
  const g = await gumshoe({ start: { room: 'i_house', x: 3, y: 5, vars: { don_dead: 1, act2_done: 1, don_found: 1, caputo_down: 1, iced: 1 }, items: { slugger: 1 }, flags: { '@i_hall/clear': true } } });
  await g.leave('left'); await g.use(13, 9);
  assert.equal(g.state().vars.things, 1);
});

test('exactly one of the three men with the booth key can be honest, and only one way round', () => {
  const says = { mickey: (k) => k !== 'mickey', lenny: (k) => k !== 'lenny', lucky: (k) => k === 'lenny' };
  const ways = Object.keys(says).filter((k) => Object.values(says).filter((f) => f(k)).length === 1);
  assert.deepEqual(ways, ['mickey']);
  assert.match(files['act2.quest'], /option "Mickey"\n\s+sound secret\n\s+set booth_named/);
});

test('without the umbrella, the pantry turns the hero back', async () => {
  const g = await gumshoe({ start: { room: 'kitchen', x: 13, y: 6, dir: 'right', vars: { don_dead: 1 } } });
  await g.leave('right');
  assert.equal(g.here(), 'kitchen');
});

test('nobody can slip past Big Paulie', async () => {
  const g = await gumshoe({ start: { room: 'hall', x: 7, y: 6, vars: { don_dead: 1 }, items: { cellarkey: 1, lighter: 1 } } });
  assert.ok(!g.reach(13, 3));
});

test('Paulie says what is still missing, whichever order it is done in', async () => {
  const at = async (vars, items = {}) => { const g = await gumshoe({ start: { room: 'hall', x: 13, y: 6, vars: { don_dead: 1, ...vars }, items } }), n = g.said.length; await g.use(13, 4); return { g, words: g.said.slice(n).join(' ') }; };
  assert.match((await at({ sal_ok: 1 })).words, /kitchen keeps records/);
  assert.match((await at({ broke_paulie: 1 })).words, /Not without Sal/);
  assert.match((await at({ broke_paulie: 1, sal_ok: 1 })).words, /Come back with a light/);
  const { g } = await at({ broke_paulie: 1, sal_ok: 1 }, { lighter: 1 });
  assert.equal(g.state().vars.paulie_moved, 1);
  assert.ok(g.reach(13, 3));
});

test('a dropped thing is picked up only once', async () => {
  const g = await gumshoe({ start: { room: 'u_drip', x: 11, y: 6, vars: { don_dead: 1, act2_done: 1 }, items: { slugger: 1 } } });
  await g.use(13, 7);
  assert.equal(g.state().vars.things, 1);
  assert.ok(!g.t.tagged('drop_cig'));
});

// Act Four, from the table.
const seated = (more = {}, clues = { page: true, waiter: true, tin: true }) => gumshoe({ start: {
  room: 'dining', x: 7, y: 8, dir: 'up',
  vars: { don_dead: 1, act1_done: 1, act2_done: 1, act3_done: 1, don_found: 1, cleared: 4, asked_nonna: 1, told_sal: 1, fed: 1, paulie_moved: 1, ...more },
  items: { umbrella: 1 }, clues, journal: { killer: 'open', sunrise: 'open' }, flags: { '@dining/on enter once when don_dead': true } } });
const HERE = 'It was someone here', DONE = "That's how it ended", BACK = 'Go back to the table';
const CASE = [HERE, 'Nonna Rosa', "The Don's last page", 'The tin, NOT SUGAR', 'The dumbwaiter'];

for (const [n, name, picks] of [
  [1, 'the truth', [...CASE, 'The truth']],
  [2, 'the heart', [...CASE, 'His heart gave out']],
  [3, 'the wrong way', [HERE, 'Sal', 'What telephone call?']],
  [4, 'the easy answer', ['It was Moretti', 'It was Moretti']],
  [5, 'forty bucks', ["Pay me, and I'll go", 'Forty dollars. Cash']],
]) {
  test(`ending ${n}, ${name}, can be reached, with and without the love poems`, async () => {
    for (const poet of [false, true]) {
      const g = await seated();
      if (poet) g.state().journal.admirer = 'done';
      await verdict(g, ...picks, DONE);
      assert.ok(g.t.ended);
      const v = g.t.slot.read().vars;
      assert.equal(v.ending, n); assert.equal(v.endings_seen, 1);
      assert.equal(g.said.some((s) => s.includes('Two for Chicago')), poet);
    }
  });
}

test('three wrong names lose the case, and you can go back to the table for another ending', async () => {
  const g = await seated();
  await g.ask(7, 3, HERE, 'Vivian'); await g.ask(7, 3, HERE, 'Father Dominic');
  assert.equal(g.state().vars.stumbles, 2);
  await g.ask(7, 3, HERE, 'Big Paulie', BACK); await g.step(120);
  assert.equal(g.here(), 'dining'); assert.equal(g.state().vars.stumbles, 0); assert.ok(!g.t.ended);
  await verdict(g, 'It was Moretti', 'It was Moretti', DONE);
  assert.equal(g.t.slot.read().vars.endings_seen, 2);
});

test('changing your mind costs nothing, and a thin case does not stand up', async () => {
  const g = await seated({}, {});
  await g.ask(7, 3, 'Give me a minute'); await g.ask(7, 3, HERE, 'Not yet');
  await g.ask(7, 3, 'It was Moretti', 'No. Forget I said it'); await g.ask(7, 3, "Pay me, and I'll go", 'No. Not like that');
  assert.ok(!g.state().vars.stumbles);
  await g.ask(7, 3, HERE, 'Nonna Rosa', "I don't know", 'The tin, NOT SUGAR', "I don't know");
  assert.equal(g.state().vars.stumbles, 1); assert.ok(!g.state().vars.ending);
});

test('a game saved at the end of the old Act Three carries on into Act Four, once', async () => {
  const vars = { don_dead: 1, act1_done: 1, act2_done: 1, act3_done: 1, don_found: 1, cleared: 4, asked_nonna: 1, told_sal: 1, fed: 1, paulie_moved: 1, broke: 4 };
  for (const [x, y] of [[7, 9], [2, 5], [13, 5]]) {
    const g = await gumshoe({ start: { room: 'dining', x, y, vars, items: { umbrella: 1 }, clues: { page: true, waiter: true, tin: true, tray: true }, journal: { killer: 'open', halfpast: 'open' }, flags: { '@dining/on enter once when don_dead': true } } });
    await g.leave('up'); await g.use(10, 5); await g.leave('down');
    assert.equal(g.said.filter((t) => t.includes('ACT FOUR')).length, 1);
    assert.equal(g.state().journal.sunrise, 'open'); assert.equal(g.state().journal.halfpast, 'done');
    await verdict(g, ...CASE, 'The truth', DONE);
    assert.ok(g.t.ended);
  }
});

test('the sixth ending, and only the sixth, opens the supper where the Don pays up', async () => {
  const five = { seen_mercy: 1, seen_framed: 1, seen_moretti: 1, seen_forty: 1, seen_nobody: 1 };
  const early = await seated({ ...five, seen_nobody: 0 });
  await assert.rejects(early.ask(7, 3, ...CASE, 'The truth', "Who's laughing?"));
  const g = await seated(five);
  await g.ask(7, 3, ...CASE, 'The truth', "Who's laughing?"); await g.step(120);
  assert.equal(g.here(), 'party');
  for (const [x, y] of [[5, 3], [10, 3], [12, 4], [12, 7], [3, 4], [3, 8], [5, 8], [10, 8], [12, 9], [5, 6], [9, 6]]) await g.use(x, y);
  await g.ask(7, 3, 'In a minute'); assert.equal(g.state().items.bucks, 1);
  await g.ask(7, 3, 'Back to the case'); await g.step(60); assert.equal(g.here(), 'dining');
  await g.ask(7, 3, ...CASE, 'The truth', "Who's laughing?"); await g.step(120);
  await g.ask(7, 3, 'Pull up a chair'); await g.step(300);
  assert.ok(g.t.ended);
});

// CAR-002. Sunrise stays open while the case does, and closes with the ending the player settles on.
const ENDINGS = [
  [1, [...CASE, 'The truth']], [2, [...CASE, 'His heart gave out']], [3, [HERE, 'Sal', 'What telephone call?']],
  [4, ['It was Moretti', 'It was Moretti']], [5, ["Pay me, and I'll go", 'Forty dollars. Cash']],
];
// Any ending, up to the question at the end of it. The sixth takes three wrong names.
const close = async (g, n, last) => {
  if (n < 6) return g.ask(7, 3, ...ENDINGS[n - 1][1], last);
  await g.ask(7, 3, HERE, 'Vivian'); await g.ask(7, 3, HERE, 'Father Dominic'); return g.ask(7, 3, HERE, 'Big Paulie', last);
};
const actFours = (g) => g.said.filter((s) => s.includes('ACT FOUR')).length;

for (const n of [1, 2, 3, 4, 5, 6]) {
  test(`settling on ending ${n} closes Sunrise in the save, and the case can still be reopened`, async () => {
    const g = await seated();
    await close(g, n, DONE); await g.step(300);
    assert.ok(g.t.ended);
    const s = g.t.slot.read();
    assert.equal(s.vars.ending, n); assert.equal(s.journal.sunrise, 'done'); assert.equal(s.journal.killer, 'done');
    // Continue shows the ending again, and the table is still there. The act doesn't start over.
    g.wants = [BACK]; await g.reload(); await g.step(120);
    assert.equal(g.here(), 'dining'); assert.equal(actFours(g), 0);
    await close(g, n === 4 ? 5 : 4, DONE); await g.step(300);
    assert.ok(g.t.ended); assert.equal(g.t.slot.read().vars.endings_seen, 2); assert.equal(g.t.slot.read().journal.sunrise, 'done');
  });
}

test('all six endings in one sitting: Sunrise stays open until the supper is over, and the Don pays once', async () => {
  const g = await seated();
  for (const n of [1, 2, 3, 4, 5]) {
    await close(g, n, BACK); await g.step(120);
    assert.equal(g.here(), 'dining'); assert.equal(g.state().vars.endings_seen, n);
    assert.equal(g.t.slot.read().journal.sunrise, 'open');
  }
  await close(g, 1, BACK); await g.step(120);           // the same one again doesn't count twice
  assert.equal(g.state().vars.endings_seen, 5);
  await close(g, 6, "Who's laughing?"); await g.step(120);
  assert.equal(g.here(), 'party'); assert.equal(g.state().vars.endings_seen, 6);
  const paid = () => g.said.filter((s) => s.includes('He took off his shoe')).length;
  await g.ask(7, 3, 'In a minute'); await g.step(60);
  assert.equal(g.state().items.bucks, 1); assert.equal(g.state().journal.sunrise, 'open'); assert.equal(paid(), 1);
  await g.reload();
  assert.equal(g.here(), 'party'); assert.equal(g.state().items.bucks, 1);
  await g.ask(7, 3, 'Back to the case'); await g.step(60);
  assert.equal(g.here(), 'dining'); assert.equal(g.state().journal.sunrise, 'open');
  await close(g, 2, "Who's laughing?"); await g.step(120);
  await g.ask(7, 3, 'Pull up a chair'); await g.step(300);
  assert.ok(g.t.ended);
  let s = g.t.slot.read();
  assert.equal(s.journal.sunrise, 'done'); assert.equal(s.items.bucks, 1); assert.equal(s.vars.endings_seen, 6); assert.equal(paid(), 1);
  // Even after Paid in Full, there's a way back, no second payment, and no second Act Four.
  await g.reload(); await g.ask(7, 3, 'Back to the case'); await g.step(60);
  assert.equal(g.here(), 'dining'); assert.equal(actFours(g), 0);
  await close(g, 3, DONE); await g.step(300);
  s = g.t.slot.read();
  assert.ok(g.t.ended); assert.equal(s.journal.sunrise, 'done'); assert.equal(s.items.bucks, 1); assert.equal(s.vars.endings_seen, 6); assert.equal(paid(), 1);
});

// Before this was fixed, a finished game was saved outside in the morning, or at the supper, with Sunrise still open. A game closed on
// the way to an ending seen before leaves the very same save, so it isn't guessed at. It's put right the next time an ending is chosen.
test('finished saves from before Sunrise closed still open, and are put right at the next ending', async () => {
  const old = { don_dead: 1, act1_done: 1, act2_done: 1, act3_done: 1, don_found: 1, cleared: 4, asked_nonna: 1, told_sal: 1, fed: 1, paulie_moved: 1, seen_truth: 1, endings_seen: 1, ending: 1 };
  const clues = { page: true, waiter: true, tin: true }, journal = { killer: 'done', sunrise: 'open' };
  const g = await gumshoe({ start: { room: 'dawn', x: 7, y: 7, dir: 'down', vars: old, items: { umbrella: 1 }, clues, journal } });
  await g.step(300);                                      // the driver settles on the last answer: that's how it ended
  assert.ok(g.t.ended); assert.equal(g.t.slot.read().journal.sunrise, 'done'); assert.equal(g.t.slot.read().vars.endings_seen, 1);

  const six = Object.fromEntries(['truth', 'mercy', 'framed', 'moretti', 'forty', 'nobody'].map((k) => [`seen_${k}`, 1]));
  const p = await gumshoe({ start: { room: 'party', x: 7, y: 9, vars: { ...old, ...six, endings_seen: 6, ending: 0, party_on: 1 }, items: { umbrella: 1, bucks: 1 }, clues, journal } });
  await p.ask(7, 3, 'Pull up a chair'); await p.step(300);
  assert.ok(p.t.ended); assert.equal(p.t.slot.read().journal.sunrise, 'done'); assert.equal(p.t.slot.read().items.bucks, 1);
});

test('an unfinished Act Four save carries on where it was', async () => {
  const g = await seated({ stumbles: 2, seen_forty: 1, endings_seen: 1 });
  await g.leave('up'); await g.step(30); await g.reload();
  assert.equal(g.here(), 'kitchen'); assert.equal(g.state().vars.stumbles, 2); assert.equal(g.state().vars.endings_seen, 1);
  await g.leave('down');
  assert.equal(g.state().journal.sunrise, 'open'); assert.equal(actFours(g), 0);
});

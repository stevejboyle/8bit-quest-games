// SPOILERS. From a whole game played by buttons to each way it can end: three root causes, with none, three or all four of Vera's
// memos, and with Gary's form read or not. The page is closed before the report is sent and again after it. Nobody is put anywhere.
import test from 'node:test';
import assert from 'node:assert/strict';
import { played, pauseAndSave, closeAndContinue, copy } from './helpers.mjs';

const CAUSES = [
  ['Vera Lindqvist', "I've already cleared my desk", '  Vera Lindqvist'],
  ['Those who said no', 'you wrote down everybody except me', '  Those who said no'],
  ['Both, in full', 'I read it. All of it.', '  Both, in full'],
];
const MEMOS = ['memo_one', 'memo_two', 'memo_three', 'memo_four'];

for (const memos of [0, 3, 4]) {
  for (const report of [false, true]) {
    let ready;
    for (const [cause, words, line] of CAUSES) {
      test(`${cause}, with ${memos} memos and Gary's form ${report ? 'read' : 'unread'}`, async () => {
        ready ||= (async () => {
          const o = await played(7, { memos: MEMOS.slice(0, memos), report, until: (t, V) => V('report_due') || (V('core_done') && t.free) });
          assert.deepEqual([o.t.w.room.id, o.t.w.state.vars.memos || 0, !!o.t.w.state.vars.read_report], ['machine', memos, report]);
          return pauseAndSave(o);
        })();
        const o = await played(7, { save: copy(await ready), cause, until: () => true }), { t, hand } = o;
        await pauseAndSave(o); await closeAndContinue(o);
        assert.equal(t.w.room.id, 'machine');
        const dawn = () => t.game.spots[t.w.room.id].map === 'dawn' && t.free;
        await hand.goOn(dawn);
        const sent = t.w.state.vars.cause;
        assert.equal(sent, CAUSES.findIndex(([c]) => c === cause) + 1);
        await pauseAndSave(o); await closeAndContinue(o);
        assert.ok(dawn()); assert.equal(t.w.state.vars.cause, sent);
        await hand.goOn();
        assert.ok(t.ended);
        const said = o.log.join('\n');
        assert.ok(said.includes(words), words);
        for (const [n, w] of [[4, 'read three years of memos over breakfast'], [3, "asked if there's more"]]) assert.equal(said.includes(w), memos === n, w);
        assert.equal(said.includes('GARY, ACCOUNTING. 211 days ago'), report, "Gary's form in the report");
        assert.ok(o.closed, 'the case was closed');
        for (const l of [line, `Vera's memos:     ${memos} of 4`, 'Crew stopped:     4 of 4']) assert.ok(o.closed.includes(l), `${l}\n${o.closed.join('\n')}`);
        for (const [, , other] of CAUSES) if (other !== line) assert.ok(!o.closed.includes(other));
      });
    }
  }
}

test('all seven quests can be finished in one game, and asking Gary twice changes nothing', async () => {
  const o = await played(7, { memos: MEMOS, report: true, until: (t, V) => V('core_done') && t.free }), { t, hand } = o;
  await hand.goOn(() => t.free && t.w.room.id === 'outside');
  await hand.use('outside', 3, 8); await hand.use('outside', 3, 8);
  assert.deepEqual(copy(t.w.state.journal), Object.fromEntries(Object.keys(t.game.quests).map((q) => [q, 'done'])));
  assert.equal(Object.keys(t.game.quests).length, 7);
  const clues = ['sender', 'missing', 'postmark', 'shepherd', 'ledger', 'monday', 'falsepos', 'garypass', 'hop', 'route', 'swampsign', 'memo'].filter((c) => t.w.state.clues[c]).length;
  await hand.goOn();
  assert.ok(t.ended);
  const [, found] = o.closed.find((l) => l.startsWith('Evidence found')).match(/(\d+) of 12/), resets = o.closed.find((l) => l.startsWith("Gary's resets"));
  assert.equal(+found, clues); assert.match(resets, / 4$/); // one for each place he's met
});

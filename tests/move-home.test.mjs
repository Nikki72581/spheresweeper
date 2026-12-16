// Moving from the old address must never lose progress.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const ctx = { module: { exports: {} }, TextEncoder, TextDecoder, btoa, atob, Uint8Array };
vm.runInNewContext(fs.readFileSync(new URL('../public/move-home.js', import.meta.url), 'utf8'), ctx);
const { collect, pack, unpack, merge, fingerprint, hasProgress } = ctx.module.exports;
const same = (a, b, m) => assert.deepEqual(JSON.parse(JSON.stringify(a)), b, m); // the script runs in its own context

const storage = (init = {}) => {
  const m = new Map(Object.entries(init));
  return {
    get length() { return m.size; }, key: (i) => [...m.keys()][i],
    getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k),
    all: () => Object.fromEntries(m),
  };
};
const trip = (from, to = {}) => { const s = storage(to); merge(s, unpack(pack(collect(storage(from))))); return s.all(); };
const C = 'spheresweeper.challenge.v1.', D = 'spheresweeper.daily.v1.';
const save = (level, n = 2) => JSON.stringify({ level, history: Array(n).fill({ tiles: [1], flags: [], hits: [], hearts: 3 }) });
const bank = (bonusHearts, bonusUndos, streak, bestStreak) => JSON.stringify({ bonusHearts, bonusUndos, streak, bestStreak });

test('a new visitor gets everything exactly as it was', () => {
  const old = { [C + 'level']: '23', [C + 'save']: save(23), [C + 'rewards']: bank(2, 1, 4, 6), [C + 'mineOn']: '23', 'spheresweeper.theme': 'dark', 'spheresweeper.guideSeen': 'yes',
    'spheresweeper.zen.v1.level': '7', 'spheresweeper.practice.v1.hard.level': '4', 'spheresweeper.practice.v1.hard.save': save(4), [D + 'completed']: '["2026-12-14"]', [D + 'save.2026-12-15']: save(1) };
  same(trip({ ...old, 'moreGames.seen': '1', 'spheresweeper.move.last': 'x' }), old);
});
test('further progress wins, with its own save, extras and mine mark', () => {
  const ahead = { [C + 'level']: '9', [C + 'save']: save(9), [C + 'rewards']: bank(1, 0, 1, 3) };
  const behind = { [C + 'level']: '5', [C + 'save']: save(5), [C + 'rewards']: bank(2, 1, 2, 2), [C + 'mineOn']: '5' };
  same(trip(behind, ahead), ahead);
  same(trip(ahead, behind), ahead);
});
test('a level started only at the old address is kept when both are on that level', () => {
  same(trip({ [C + 'level']: '1', [C + 'save']: save(1), [C + 'mineOn']: '1' }, { [C + 'level']: '1' }), { [C + 'level']: '1', [C + 'save']: save(1), [C + 'mineOn']: '1' });
  assert.equal(trip({ [C + 'level']: '4', [C + 'save']: save(4, 9) }, { [C + 'level']: '4', [C + 'save']: save(4, 2) })[C + 'save'], save(4, 2));
});
test('the best streak is kept, finished dailies are combined, and settings chosen here stay', () => {
  const r = trip({ [C + 'level']: '2', [C + 'rewards']: bank(0, 0, 0, 7), [D + 'completed']: '["2026-12-13"]', 'spheresweeper.theme': 'dark' },
    { [C + 'level']: '4', [C + 'rewards']: bank(1, 0, 1, 1), [D + 'completed']: '["2026-12-15"]', 'spheresweeper.theme': 'light' });
  same([JSON.parse(r[C + 'rewards']), r[D + 'completed'], r['spheresweeper.theme']], [{ bonusHearts: 1, bonusUndos: 0, streak: 1, bestStreak: 7 }, '["2026-12-13","2026-12-15"]', 'light']);
});

test('damaged or foreign links are ignored', () => {
  for (const bad of ['', '%%%', 'abc', btoa('{"v":2}')]) assert.equal(unpack(bad), null);
  same(unpack(btoa(JSON.stringify({ v: 1, data: { 'evil.key': 'x', 'spheresweeper.challenge.v1.level': 5 } }))), {});
  same(trip({ 'spheresweeper.challenge.v1.level': 'banana' }, { 'spheresweeper.challenge.v1.level': '3' }), { 'spheresweeper.challenge.v1.level': '3' });
});
test('only real progress changes the fingerprint and the message', () => {
  assert.equal(fingerprint({ [C + 'level']: '3' }), fingerprint({ [C + 'level']: '3', [C + 'save']: 'b', 'spheresweeper.zen.v1.level': '1' }));
  assert.notEqual(fingerprint({ [C + 'level']: '3' }), fingerprint({ [C + 'level']: '4' }));
  assert.equal(hasProgress({ [C + 'level']: '1', 'spheresweeper.theme': 'dark' }), false);
  assert.equal(hasProgress({ [C + 'level']: '1', [C + 'save']: save(1) }), true);
});

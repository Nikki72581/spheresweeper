import test from 'node:test';
import assert from 'node:assert/strict';
import { SIZES, sphereOf } from '../src/sphere.ts';
import { TIERS, deduce, flood, generateDailyLevel, generateLevel, generatePracticeLevel } from '../src/level.ts';
import { dayOffset } from '../src/daily.ts';

test('every sphere is hexagons plus exactly 12 pentagons', () => {
  for (const [size, count] of Object.entries(SIZES)) {
    const tiles = sphereOf(Number(size));
    assert.equal(tiles.length, count);
    assert.equal(tiles.filter((t) => t.near.length === 5).length, 12);
    assert.equal(tiles.filter((t) => t.near.length === 6).length, count - 12);
    for (const t of tiles) {
      assert.equal(t.corners.length, t.near.length);
      for (const n of t.near) assert.ok(tiles[n].near.includes(t.id));
    }
  }
});

/** Plays a board with the solver, checking every step against the real mines. */
function clears(level) {
  const { tiles, mine, num, start, mines } = level;
  assert.equal(mine.filter(Boolean).length, mines);
  assert.ok(!mine[start] && num[start] === 0, 'the first tile opens a patch');
  const open = tiles.map(() => false), known = tiles.map(() => false);
  const first = flood(tiles, num, open, start).length;
  assert.ok(first <= tiles.length * 0.4, `the first tap opens ${first} of ${tiles.length}`);
  for (let d; (d = deduce(tiles, num, open, known, mines));) {
    assert.ok(d.safe.every((i) => !mine[i]) && d.mines.every((i) => mine[i]), 'the solver is never wrong');
    for (const i of d.mines) known[i] = true;
    for (const i of d.safe) flood(tiles, num, open, i);
  }
  assert.ok(tiles.every((t) => open[t.id] !== mine[t.id]), 'no guess is needed');
}

test('levels 1 to 300 need no guess', () => { for (let n = 1; n <= 300; n++) clears(generateLevel(n)); });
test('two years of daily spheres need no guess', () => { for (let d = 0; d < 730; d++) clears(generateDailyLevel(dayOffset('2026-12-14', d))); });
test('practice spheres need no guess in any tier', () => { for (const t of TIERS) for (let n = 1; n <= 60; n++) clears(generatePracticeLevel(n, t.label)); });

test('the same level is always the same board', () => {
  const key = (l) => JSON.stringify([l.start, l.mine]);
  assert.equal(key(generateLevel(12)), key(generateLevel(12)));
  assert.equal(key(generateDailyLevel('2027-01-01')), key(generateDailyLevel('2027-01-01')));
  assert.notEqual(key(generateDailyLevel('2027-01-01')), key(generateDailyLevel('2027-01-02')));
  assert.throws(() => generateDailyLevel('2027-02-30'));
});

test('level 1 is a gentle start: few mines, and numbers to read after the first tap', () => {
  const { tiles, num, start, mines } = generateLevel(1), open = tiles.map(() => false);
  assert.equal(tiles.length, 92);
  assert.equal(mines, 9);
  const opened = flood(tiles, num, open, start).map(([i]) => i);
  const facing = opened.filter((i) => num[i] && tiles[i].n.reduce((s, x, k) => s + x * tiles[start].n[k], 0) > 0.55);
  assert.ok(facing.length >= 6);
  assert.ok(opened.length < (tiles.length - mines) / 2);
});

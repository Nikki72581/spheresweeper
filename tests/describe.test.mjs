import test from 'node:test';
import assert from 'node:assert/strict';
import { describeOpening, describeTile, unfinished } from '../src/describe.ts';
import { flood, generateLevel } from '../src/level.ts';

const board = () => {
  const level = generateLevel(1), none = () => level.tiles.map(() => false);
  return { level, open: none(), flag: none(), hit: none(), started: false, won: false };
};
const begin = (b) => { const opened = flood(b.level.tiles, b.level.num, b.open, b.level.start).map(([i]) => i); b.started = true; return opened; };

test('before the first move there is one place to go, and it says so', () => {
  const b = board();
  assert.deepEqual(unfinished(b), [b.level.start]);
  assert.match(describeTile(b, b.level.start), /^(Hexagon|Pentagon), covered\. This is the tile to start with$/);
});
test('opening says the number first, then how far it spread', () => {
  const b = board(), opened = begin(b);
  assert.equal(describeOpening(b, b.level.start, opened), `Opened, no mines around it. ${opened.length - 1} more opened with it`);
});
test('a covered tile lists the numbers beside it, and never gives a mine away', () => {
  const b = board(); begin(b);
  const todo = unfinished(b);
  assert.ok(todo.length);
  for (const i of todo) {
    const numbers = b.level.tiles[i].near.filter((k) => b.open[k] && b.level.num[k]).map((k) => b.level.num[k]).sort((x, y) => x - y);
    const text = describeTile(b, i);
    assert.deepEqual((text.match(/\d/g) ?? []).map(Number), numbers);
    assert.doesNotMatch(text, /mine/);
  }
});
test('an open number says what is marked and still covered around it', () => {
  const b = board(); begin(b);
  const i = b.level.tiles.find((t) => b.open[t.id] && b.level.num[t.id]).id, mine = b.level.tiles[i].near.find((k) => b.level.mine[k]);
  const covered = b.level.tiles[i].near.filter((k) => !b.open[k]).length;
  b.flag[mine] = true;
  assert.match(describeTile(b, i), new RegExp(`open, ${b.level.num[i]}\\. 1 marked${covered > 1 ? `, ${covered - 1} covered` : ''} around it$`));
  assert.match(describeTile(b, mine), /flagged/);
  assert.ok(!unfinished(b).includes(mine));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { tileMesh } from '../src/ball.ts';
import { sphereOf, SIZES } from '../src/sphere.ts';

for (const size of Object.keys(SIZES).map(Number)) {
  test(`the 3D sphere of size ${size} has every tile, facing out, next to its real neighbors`, () => {
    const tiles = sphereOf(size), { points, faces } = tileMesh(tiles), count = points.length / 20;
    assert.ok(points.every(Number.isFinite));
    assert.ok(faces.every((i) => i < count));
    const seen = new Set(), beside = tiles.map(() => new Set());
    for (let i = 0; i < count; i++) {
      const v = points.subarray(i * 20, i * 20 + 20), id = v[16];
      seen.add(id);
      assert.equal(v[19] === 1, tiles[id].near.length === 5);
      for (const other of [v[17], v[18]]) if (other !== id) { assert.ok(tiles[id].near.includes(other)); beside[id].add(other); }
      // Away from the edge, the point is clearly on this tile. (Edges aren't exactly halfway between two middles.)
      if (v[15] < 0.14) continue;
      const near = tiles.reduce((a, b) => (Math.hypot(b.n[0] - v[0], b.n[1] - v[1], b.n[2] - v[2]) < Math.hypot(a.n[0] - v[0], a.n[1] - v[1], a.n[2] - v[2]) ? b : a));
      assert.equal(near.id, id);
    }
    assert.equal(seen.size, tiles.length);
    tiles.forEach((t) => assert.equal(beside[t.id].size, t.near.length));
  });
}

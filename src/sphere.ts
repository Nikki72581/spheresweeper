/** The sphere itself: hexagons plus exactly 12 pentagons, and how tiles touch. */
export type V3 = [number, number, number];

export interface Tile {
  id: number;
  /** Center of the tile on a sphere of radius 1 (also the way it faces). */
  n: V3;
  /** Tiles sharing an edge: six for a hexagon, five for a pentagon. */
  near: number[];
  corners: V3[];
}

/** How finely the sphere is cut, and how many tiles that makes (10 × size² + 2). */
export const SIZES = { 2: 42, 3: 92, 4: 162, 5: 252 } as const;
export type Size = keyof typeof SIZES;

const norm = (v: number[]): V3 => {
  const l = Math.hypot(...v);
  return [v[0] / l, v[1] / l, v[2] / l];
};
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Split each face of an icosahedron into size² triangles; every point becomes a tile. */
export function buildSphere(size: number): Tile[] {
  const p = (1 + Math.sqrt(5)) / 2;
  const V = [[-1, p, 0], [1, p, 0], [-1, -p, 0], [1, -p, 0], [0, -1, p], [0, 1, p], [0, -1, -p], [0, 1, -p], [p, 0, -1], [p, 0, 1], [-p, 0, -1], [-p, 0, 1]].map(norm);
  const F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  const points: V3[] = [];
  const seen = new Map<string, number>();
  const triangles: number[][] = [];
  const add = (raw: number[]) => {
    const v = norm(raw);
    const key = v.map((x) => Math.round(x * 1e4) + 0).join();
    let id = seen.get(key);
    if (id === undefined) { id = points.length; seen.set(key, id); points.push(v); }
    return id;
  };
  for (const [a, b, c] of F) {
    const at = (i: number, j: number) => add([0, 1, 2].map((k) => V[a][k] * (size - i - j) + V[b][k] * i + V[c][k] * j));
    for (let i = 0; i < size; i++) {
      for (let j = 0; j < size - i; j++) {
        triangles.push([at(i, j), at(i + 1, j), at(i, j + 1)]);
        if (i + j < size - 1) triangles.push([at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]);
      }
    }
  }
  const near = points.map(() => new Set<number>());
  const corners = points.map((): V3[] => []);
  for (const t of triangles) {
    const middle = norm([0, 1, 2].map((k) => points[t[0]][k] + points[t[1]][k] + points[t[2]][k]));
    for (const a of t) {
      corners[a].push(middle);
      for (const b of t) if (a !== b) near[a].add(b);
    }
  }
  return points.map((n, id) => {
    const [x, y, z] = n;
    const u = norm(Math.abs(y) < 0.9 ? [z, 0, -x] : [0, -z, y]);
    const w: V3 = [y * u[2] - z * u[1], z * u[0] - x * u[2], x * u[1] - y * u[0]];
    const angle = (c: V3) => Math.atan2(dot(c, w), dot(c, u));
    return { id, n, near: [...near[id]], corners: corners[id].sort((a, b) => angle(a) - angle(b)) };
  });
}

const cache = new Map<number, Tile[]>();
export function sphereOf(size: Size): Tile[] {
  let tiles = cache.get(size);
  if (!tiles) cache.set(size, tiles = buildSphere(size));
  return tiles;
}

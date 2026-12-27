import { validDate } from './daily.ts';
import { SIZES, sphereOf } from './sphere.ts';
import type { Size, Tile } from './sphere.ts';

export type Difficulty = 'easy' | 'medium' | 'hard' | 'expert' | 'extreme';

export interface Level {
  number: number;
  difficulty: Difficulty;
  tiles: Tile[];
  /** The tile to open first. It and everything touching it are clear. */
  start: number;
  mine: boolean[];
  /** Mines touching each tile. */
  num: number[];
  mines: number;
}

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- logic ----------

export interface Deduction {
  safe: number[];
  mines: number[];
  /** The one or two open numbers that prove it. Empty when it comes from the mine count. */
  why: number[];
}

/**
 * One step of logic from what the player can see. `known` marks mines already
 * proven. Used both to check that a board needs no guess and to give hints.
 */
export function deduce(tiles: Tile[], num: number[], open: boolean[], known: boolean[], total: number): Deduction | null {
  const clues = new Map<number, { hidden: number[]; left: number }>();
  for (const t of tiles) {
    if (!open[t.id] || known[t.id]) continue;
    const hidden = t.near.filter((n) => !open[n] && !known[n]);
    if (hidden.length) clues.set(t.id, { hidden, left: num[t.id] - t.near.filter((n) => known[n]).length });
  }
  for (const [id, { hidden, left }] of clues) {
    if (left === 0) return { safe: hidden, mines: [], why: [id] };
    if (left === hidden.length) return { safe: [], mines: hidden, why: [id] };
  }
  // Two numbers sharing hidden tiles can settle the tiles they don't share.
  for (const [a, A] of clues) {
    for (const b of new Set(A.hidden.flatMap((n) => tiles[n].near))) {
      const B = clues.get(b);
      if (!B || a === b) continue;
      const onlyA = A.hidden.filter((n) => !B.hidden.includes(n));
      const onlyB = B.hidden.filter((n) => !A.hidden.includes(n));
      if (A.left - B.left === onlyA.length && onlyA.length + onlyB.length) return { safe: onlyB, mines: onlyA, why: [a, b] };
    }
  }
  const rest = tiles.filter((t) => !open[t.id] && !known[t.id]).map((t) => t.id);
  const left = total - known.filter(Boolean).length;
  if (rest.length && left === 0) return { safe: rest, mines: [], why: [] };
  if (rest.length && left === rest.length) return { safe: [], mines: rest, why: [] };
  return null;
}

/** Open a tile, and everything around it while the numbers are zero. Returns [tile, ring] pairs. */
export function flood(tiles: Tile[], num: number[], open: boolean[], start: number): [number, number][] {
  const opened: [number, number][] = [];
  const queue: [number, number][] = [[start, 0]];
  for (let q = 0; q < queue.length; q++) {
    const [i, ring] = queue[q];
    if (open[i]) continue;
    open[i] = true;
    opened.push([i, ring]);
    if (num[i] === 0) for (const n of tiles[i].near) if (!open[n]) queue.push([n, ring + 1]);
  }
  return opened;
}

/** Can the whole board be cleared from `start` by logic alone? */
export function solvable(tiles: Tile[], mine: boolean[], num: number[], start: number, total: number): boolean {
  const open = tiles.map(() => false);
  const known = tiles.map(() => false);
  flood(tiles, num, open, start);
  for (let d = deduce(tiles, num, open, known, total); d; d = deduce(tiles, num, open, known, total)) {
    for (const m of d.mines) known[m] = true;
    for (const s of d.safe) flood(tiles, num, open, s);
  }
  return tiles.every((t) => open[t.id] || mine[t.id]);
}

// ---------- boards ----------

interface Cut { size: Size; density: number }
/** The most the first tap may open, as a share of the sphere. */
const FIRST_PATCH = 0.4;

/** Deal mines until the board can be finished without a guess. */
function build(number: number, difficulty: Difficulty, { size, density }: Cut, rng: () => number): Level {
  const tiles = sphereOf(size);
  const start = Math.floor(rng() * tiles.length);
  const clear = new Set([start, ...tiles[start].near]);
  const spots = tiles.map((t) => t.id).filter((i) => !clear.has(i));
  let mines = Math.round(SIZES[size] * density);
  for (let tries = 1; ; tries++) {
    if (tries % 800 === 0) mines--; // never needed so far; keeps this from running forever
    for (let i = 0; i < mines; i++) {
      const j = i + Math.floor(rng() * (spots.length - i));
      [spots[i], spots[j]] = [spots[j], spots[i]];
    }
    const mine = tiles.map(() => false);
    for (let i = 0; i < mines; i++) mine[spots[i]] = true;
    const num = tiles.map((t) => t.near.filter((n) => mine[n]).length);
    // Don't let the first tap give most of the sphere away.
    if (tries < 400 && flood(tiles, num, tiles.map(() => false), start).length > tiles.length * FIRST_PATCH) continue;
    if (solvable(tiles, mine, num, start, mines)) return { number, difficulty, tiles, start, mine, num, mines };
  }
}

/** Each tier rolls one of its cuts, so levels of a tier still vary. */
export const TIERS: { label: Difficulty; cuts: Cut[] }[] = [
  { label: 'easy', cuts: [{ size: 3, density: 0.15 }, { size: 3, density: 0.17 }, { size: 2, density: 0.2 }] },
  { label: 'medium', cuts: [{ size: 3, density: 0.2 }, { size: 4, density: 0.16 }, { size: 4, density: 0.18 }] },
  { label: 'hard', cuts: [{ size: 4, density: 0.2 }, { size: 3, density: 0.24 }, { size: 4, density: 0.22 }] },
  { label: 'expert', cuts: [{ size: 5, density: 0.18 }, { size: 4, density: 0.24 }, { size: 5, density: 0.2 }] },
  { label: 'extreme', cuts: [{ size: 5, density: 0.22 }, { size: 5, density: 0.24 }] },
];

/**
 * Which tier a level uses (same curve as Untangle). Levels 1 and 2 are easy.
 * After that the tier trends upwards but each level rolls a bit up or down,
 * so a hard level can be followed by a breather.
 */
export function tierIndex(number: number): number {
  if (number <= 2) return 0;
  const rng = mulberry32(number * 104729 + 7);
  const base = Math.min(4, Math.floor((number - 2) / 3));
  const roll = rng();
  const offset = roll < 0.2 ? -2 : roll < 0.45 ? -1 : roll < 0.85 ? 0 : 1;
  return Math.max(0, Math.min(4, base + offset));
}

const roll = (cuts: Cut[], rng: () => number) => cuts[Math.floor(rng() * cuts.length)];

export function generateLevel(number: number): Level {
  const rng = mulberry32(number * 7919 + 13);
  // Level 1: a gentle introduction. Few mines, on tiles small enough that several numbers face the player.
  if (number <= 1) return build(number, 'easy', { size: 3, density: 0.1 }, rng);
  const tier = TIERS[tierIndex(number)];
  return build(number, tier.label, roll(tier.cuts, rng), rng);
}

/** Version 1 daily generator: keep this stable so saved daily spheres still match. */
export function generateDailyLevel(date: string): Level {
  if (!validDate(date)) throw new Error('Invalid daily puzzle date');
  const number = Number(date.replaceAll('-', ''));
  return build(number, 'medium', { size: 4, density: 0.17 }, mulberry32(number * 7919 + 0x6d2b79f5));
}

/** Fixed-tier practice spheres have their own seeds, independent of the campaigns. */
export function generatePracticeLevel(number: number, difficulty: Difficulty): Level {
  const index = TIERS.findIndex((t) => t.label === difficulty);
  if (index < 0 || !Number.isSafeInteger(number) || number < 1) throw new Error('Invalid practice puzzle');
  const rng = mulberry32(number * 7919 + (index + 1) * 104729 + 0x1234abcd);
  return build(number, difficulty, roll(TIERS[index].cuts, rng), rng);
}

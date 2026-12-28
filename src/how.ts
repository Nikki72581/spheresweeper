/** The pictures in How to play: the real sphere in the player's own theme, posed on level 1. */
import { flood, generateLevel } from './level.ts';
import type { Board, SphereView } from './sphere-view.ts';

/** From menu.js. */
interface Signs {
  on(canvas: HTMLCanvasElement): CanvasRenderingContext2D;
  touch(c: CanvasRenderingContext2D, x: number, y: number): void;
}

export function drawHow(page: HTMLElement, view: SphereView) {
  const { HowSign } = window as unknown as { HowSign: Signs };
  const level = generateLevel(1), { tiles, mine, num, start } = level, none = tiles.map(() => false);
  const fresh: Board = { level, open: none, flag: none, hit: none, started: false, won: false };
  const open = [...none];
  for (const [i] of flood(tiles, num, open, start)) open[i] = true;
  // A tile that is open with a number on it, and a mine beside it: the closer to the middle, the better it shows.
  const front = (i: number) => { const a = tiles[i].n, b = tiles[start].n; return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; };
  const best = (ok: (i: number) => boolean) => tiles.map((t) => t.id).filter(ok).sort((a, b) => front(b) - front(a))[0];
  const flagged = best((i) => mine[i] && tiles[i].near.some((j) => open[j]));
  const number = best((i) => open[i] && num[i] > 0 && tiles[i].near.includes(flagged));
  const flag = none.map((_, i) => i === flagged);
  for (const canvas of page.querySelectorAll<HTMLCanvasElement>('canvas[data-how]')) {
    const c = HowSign.on(canvas), kind = canvas.dataset.how;
    if (kind === 'start') { view.pose(c, 300, 250, fresh, start, 1); HowSign.touch(c, 137, 140); continue; }
    c.save();
    c.beginPath(); c.roundRect(4, 4, 292, 242, 26); c.clip(); // up close, so the sphere fills the picture
    view.pose(c, 300, 250, { ...fresh, open, flag: kind === 'flag' ? flag : none, started: true }, number, 1.8);
    c.restore();
  }
}

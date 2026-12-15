import type { Board } from './sphere-view.ts';

/** Words for screen readers. No page in sight, so tests/describe.test.mjs can check them. */

const list = (a: string[]) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);

/** The tile in the middle: its shape, what it shows, and what can be read around it. */
export function describeTile({ level, open, flag, hit, started }: Board, id: number): string {
  const { near } = level.tiles[id], shape = near.length === 5 ? 'Pentagon' : 'Hexagon';
  if (hit[id]) return `${shape}, opened mine`;
  if (open[id]) {
    const marked = near.filter((k) => flag[k] || hit[k]).length, covered = near.filter((k) => !open[k] && !flag[k]).length;
    const around = [marked && `${marked} marked`, covered && `${covered} covered`].filter(Boolean).join(', ');
    return `${shape}, open, ${level.num[id] || 'no mines around it'}${level.num[id] ? `. ${around || 'Nothing left'} around it` : ''}`;
  }
  if (!started) return `${shape}, covered${id === level.start ? '. This is the tile to start with' : ''}`;
  const numbers = near.filter((k) => open[k] && !hit[k] && level.num[k]).map((k) => level.num[k]).sort((a, b) => a - b);
  return `${shape}, ${flag[id] ? 'flagged' : 'covered'}${numbers.length ? `, next to ${list(numbers.map((n) => `a ${n}`))}` : ''}`;
}

/** What opening did: the tile's own number first, then how far it spread. */
export function describeOpening({ level, hit }: Board, id: number, opened: number[]): string {
  if (opened.some((k) => hit[k])) return 'A mine';
  if (!opened.length) return '';
  if (!opened.includes(id)) return `${opened.length} opened around it`;
  const what = `Opened, ${level.num[id] || 'no mines around it'}`;
  return opened.length > 1 ? `${what}. ${opened.length - 1} more opened with it` : what;
}

/** Covered, unflagged tiles worth a look: those beside an open number, or any that are left. */
export function unfinished({ level, open, flag, hit, started }: Board): number[] {
  if (!started) return [level.start];
  const left = level.tiles.filter((t) => !open[t.id] && !flag[t.id]);
  const edge = left.filter((t) => t.near.some((k) => open[k] && !hit[k]));
  return (edge.length ? edge : left).map((t) => t.id);
}

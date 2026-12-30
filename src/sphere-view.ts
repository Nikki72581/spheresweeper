import { FLAG_FOOT, NUMBER_FONT, PLAIN_FONT, drawBloom, drawBurst, drawFlag, drawFlagPicture, drawFlagShadow, drawFlower, drawMine, drawNumber, drawPlainNumber, picture } from './art.ts';
import { Ball } from './ball.ts';
import type { TileState } from './ball.ts';
import { RING_MS } from './feedback.ts';
import type { Level } from './level.ts';
import type { Tier } from './rewards.ts';
import { dot } from './sphere.ts';
import type { V3 } from './sphere.ts';
import { css, mix, numberColors } from './themes.ts';
import type { Look, RGB } from './themes.ts';

type Matrix = [V3, V3, V3];

const EYE = 4.6;          // eye distance, in sphere radii
const SUNK = 0.945;       // opened tiles sit this low; covered ones sit at 1
const DRAG_PX = 8;        // a finger may wobble this much and still be a tap
const HOLD_MS = 380;      // how long a hold takes to place a flag
const RIM = 0.36;         // tiles turned further away than this swing round before they respond
const GLIDE = 0.93;       // how long the sphere keeps turning after a flick (nearer 1 = longer)
const ZOOM = [0.7, 2.4];
const TURN_MS = 480;      // swinging a tile round to face the player
const REST = 0.485;       // where the sphere sits in the stage, top to bottom
const RAISED = 0.37;      // and where it moves to make room for the result card
const GLOW = '#fff3c4';   // tiles a hint points at, and the first tile

const about = ([x, y, z]: V3, a: number): Matrix => {
  const c = Math.cos(a), s = Math.sin(a), t = 1 - c;
  return [[t * x * x + c, t * x * y - s * z, t * x * z + s * y], [t * x * y + s * z, t * y * y + c, t * y * z - s * x], [t * x * z - s * y, t * y * z + s * x, t * z * z + c]];
};
const mul = (P: Matrix, Q: Matrix) => P.map((r) => [0, 1, 2].map((j) => r[0] * Q[0][j] + r[1] * Q[1][j] + r[2] * Q[2][j])) as Matrix;
const turned = (M: Matrix, v: V3): V3 => [dot(M[0], v), dot(M[1], v), dot(M[2], v)];
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** A saved view is only used if it is a real rotation. */
export function validTurn(m: unknown): m is Matrix {
  if (!Array.isArray(m) || m.length !== 3 || !m.every((r) => Array.isArray(r) && r.length === 3 && r.every(Number.isFinite))) return false;
  const [a, b, c] = m as Matrix;
  return [dot(a, a) - 1, dot(b, b) - 1, dot(c, c) - 1, dot(a, b), dot(b, c), dot(a, c)].every((x) => Math.abs(x) < 0.02);
}

/** What the view needs to know about the game. The game owns and changes it. */
export interface Board {
  level: Level;
  open: boolean[];
  flag: boolean[];
  hit: boolean[];
  started: boolean;
  won: boolean;
}

interface Mote { x: number; y: number; vx: number; vy: number; size: number; spin: number; color: RGB; life: number }

/**
 * Draws the sphere on a canvas and turns touches into taps and holds. It turns
 * freely in every direction, like Untangle's cube, with the same glide.
 */
export class SphereView {
  board!: Board;
  look!: Look;
  dark = false;
  contrast = false;
  /** Drifting motes and the idle float. */
  ambient = true;
  /** Set by hints: tiles that glow, and the numbers behind it. */
  hint: { on: number[]; why: number[] } | null = null;

  onPress: (tile: number, kind: 'tap' | 'hold') => void = () => {};
  /** A tile near the rim was tapped and is swinging round. */
  onRim: () => void = () => {};
  canPlay: () => boolean = () => true;
  /** Keyboard play: the middle tile was opened or flagged, another tile is in the middle, or N or P asks for the next unfinished one. */
  onKey: (tile: number, kind: 'tap' | 'hold') => void = () => {};
  onMiddle: (tile: number) => void = () => {};
  onJump: (way: 1 | -1) => void = () => {};

  private g: CanvasRenderingContext2D;
  private ball = new Ball();
  private turn: Matrix = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  private spin = [0, 0];
  private zoom = 1;
  private swing: { id: number; from: Matrix; axis: V3; angle: number; at: number } | null = null;
  private rise = REST;
  private w = 0;
  private h = 0;
  private dirty = true;
  private cursor = false;
  private openAt: number[] = [];
  private bloomAt = 0;
  private spinRate = 0;
  private motes: Mote[] = [];
  private petals: Mote[] = [];
  private last = performance.now();
  private reduced = matchMedia('(prefers-reduced-motion: reduce)');

  private fingers = new Map<number, { x: number; y: number }>();
  private flagAt = new Map<number, number>();
  private flagsFor: object | null = null;
  private press: { x: number; y: number; timer: number; hit: { id: number; z: number } | null } | null = null;
  private pinch = 0;
  private movedAt = 0;
  private ctrlAt = -Infinity;

  constructor(private canvas: HTMLCanvasElement) {
    this.g = canvas.getContext('2d')!;
    this.listen();
    this.ball.onChange = () => this.redraw();
    document.fonts?.load(PLAIN_FONT).then(() => this.redraw()).catch(() => { /* falls back to the system's font */ });
    document.fonts?.load(NUMBER_FONT).then(() => this.redraw()).catch(() => { /* falls back to a system serif */ });
    const loop = () => { this.frame(); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }

  // ---------- board ----------

  setBoard(board: Board) {
    this.board = board;
    this.openAt = board.open.map(() => 0);
    this.hint = null;
    this.petals = [];
    this.rise = REST;
    this.spinRate = 0;
    this.resetView();
  }

  /** Tiles that just opened, with how many rings out each one is. */
  opened(tiles: [number, number][]) {
    const now = performance.now();
    for (const [id, ring] of tiles) this.openAt[id] = now + ring * RING_MS;
    this.redraw();
  }

  celebrate(tier: Tier) {
    const still = this.reduced.matches;
    this.bloomAt = performance.now() + (still ? -1e5 : 450);
    this.spinRate = tier === 'calm' ? 0.0035 : tier === 'perfect' ? 0.005 : 0.0065;
    this.cursor = false;
    if (!still && this.ambient && tier !== 'calm') {
      const r = this.radius();
      for (let i = 0; i < (tier === 'streak' ? 70 : 38); i++) {
        const a = Math.random() * 2 * Math.PI, v = 40 + Math.random() * 110;
        this.petals.push({ x: this.w / 2 + Math.cos(a) * r * 0.9, y: this.h * this.rise + Math.sin(a) * r * 0.9, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 70, size: 3.5 + Math.random() * 4, spin: Math.random() * 6, color: this.look.petals[i % this.look.petals.length], life: -0.5 - Math.random() * 0.8 });
      }
    }
    this.redraw();
  }

  redraw() { this.dirty = true; }

  // ---------- turning ----------

  get orientation(): Matrix { return this.turn; }
  set orientation(m: Matrix) { this.turn = m; this.swing = null; this.spin = [0, 0]; this.redraw(); }

  /** Whole sphere in view, with the first tile facing the player. */
  resetView() {
    this.zoom = 1;
    this.face(this.board.level.start, true);
    this.turn = mul(about([1, 0, 0], 0.12), mul(about([0, 1, 0], -0.1), this.turn));
  }

  /** Swing a tile round to face the player. `exact` centers it even if it's already near the middle. */
  face(id: number, atOnce = false, exact = false) {
    const n = turned(this.turn, this.board.level.tiles[id].n);
    const angle = Math.acos(clamp(n[2], -1, 1)), l = Math.hypot(n[0], n[1]);
    this.spin = [0, 0];
    this.swing = null;
    this.redraw();
    if (angle < 0.35 && !atOnce && !exact) return;
    const axis: V3 = l < 1e-6 ? [0, 1, 0] : [n[1] / l, -n[0] / l, 0];
    if (atOnce || this.reduced.matches) this.turn = mul(about(axis, angle), this.turn);
    else this.swing = { id, from: this.turn, axis, angle, at: performance.now() };
  }

  /** How squarely a tile faces the player: 1 straight on, 0 at the rim, below 0 behind. */
  facing(id: number) { return turned(this.turn, this.board.level.tiles[id].n)[2]; }

  /** The tile the keyboard acts on: the one in the middle, or on its way there. */
  middle() {
    return this.swing ? this.swing.id : this.board.level.tiles.reduce((a, b) => (this.facing(b.id) > this.facing(a.id) ? b : a)).id;
  }

  /** Where a tile's center is on the page. */
  where(id: number) {
    const n = turned(this.turn, this.board.level.tiles[id].n), k = this.focal() / (EYE - n[2]), b = this.canvas.getBoundingClientRect();
    return { x: b.left + this.w / 2 + n[0] * k, y: b.top + this.h * this.rise - n[1] * k };
  }

  private roll(dx: number, dy: number) {
    const a = Math.hypot(dx, dy);
    if (!a) return;
    this.turn = mul(about([dy / a, dx / a, 0], a), this.turn);
    this.redraw();
  }
  private zoomBy(k: number) { this.zoom = clamp(this.zoom * k, ZOOM[0], ZOOM[1]); this.redraw(); }
  private radius() { return Math.min(this.w * 0.48, this.h * 0.46) * this.zoom; }
  private focal() { return this.radius() * Math.sqrt(EYE * EYE - 1); }

  resize(w: number, h: number) {
    if (!w || !h) return;
    const k = Math.min(2, devicePixelRatio || 1);
    this.w = w; this.h = h;
    this.canvas.width = Math.round(w * k);
    this.canvas.height = Math.round(h * k);
    this.g.setTransform(k, 0, 0, k, 0, 0);
    this.motes = [];
    if (this.board) this.draw(performance.now());
  }

  /** Draws another board into a picture elsewhere on the page, with one tile facing the player (see how.ts). */
  pose(into: CanvasRenderingContext2D, w: number, h: number, board: Board, tile: number, zoom: number) {
    const { canvas, g, turn, w: w0, h: h0, zoom: z0, rise, hint, openAt, ambient, petals, cursor, swing, spin } = this, own = this.board;
    const picture = document.createElement('canvas'), k = into.canvas.width / w;
    picture.width = w * k; picture.height = h * k;
    Object.assign(this, { canvas: picture, g: picture.getContext('2d')!, w, h, zoom, rise: 0.5, hint: null, openAt: board.open.map(() => 0), ambient: false, petals: [], cursor: false, board });
    this.g.setTransform(k, 0, 0, k, 0, 0);
    this.face(tile, true);
    this.turn = mul(about([1, 0, 0], 0.12), mul(about([0, 1, 0], -0.1), this.turn));
    this.draw(performance.now());
    into.drawImage(picture, 0, 0, w, h);
    Object.assign(this, { canvas, g, turn, w: w0, h: h0, zoom: z0, rise, hint, openAt, ambient, petals, cursor, swing, spin, board: own });
    this.redraw();
  }

  // ---------- input ----------

  /** The tile under a point on the page. */
  private pick(e: PointerEvent | MouseEvent) {
    const b = this.canvas.getBoundingClientRect(), f = this.focal();
    const x = (e.clientX - b.left - this.w / 2) / f, y = -(e.clientY - b.top - this.h * this.rise) / f;
    const a = x * x + y * y + 1, q = EYE * EYE - a * (EYE * EYE - 1);
    if (q < 0) return null;
    const s = (EYE - Math.sqrt(q)) / a, point: V3 = [x * s, y * s, EYE - s];
    let best = -1, hit: { id: number; z: number } | null = null;
    for (const t of this.board.level.tiles) {
      const n = turned(this.turn, t.n), d = dot(n, point);
      if (d > best) { best = d; hit = { id: t.id, z: n[2] }; }
    }
    return hit;
  }

  private act(hit: { id: number; z: number } | null, kind: 'tap' | 'hold') {
    if (!hit || !this.canPlay()) return;
    // Tiles near the rim are thin and easy to mis-tap, so bring them round first.
    if (hit.z < RIM) { this.face(hit.id); this.onRim(); return; }
    this.onPress(hit.id, kind);
  }

  private dropPress() {
    if (this.press) clearTimeout(this.press.timer);
    this.press = null;
  }
  private spread() {
    const [a, b] = [...this.fingers.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  }

  private listen() {
    const c = this.canvas;
    c.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      // Ctrl+click is the Mac's right-click: flag, and never open.
      if (e.pointerType === 'mouse' && e.ctrlKey) {
        this.ctrlAt = performance.now();
        this.act(this.pick(e), 'hold');
        return;
      }
      this.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try { c.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
      this.spin = [0, 0]; this.swing = null; this.cursor = false; this.redraw();
      this.dropPress();
      if (this.fingers.size > 1) { this.pinch = this.spread(); return; }
      const hit = this.pick(e);
      this.press = { x: e.clientX, y: e.clientY, hit, timer: window.setTimeout(() => { this.press = null; this.act(hit, 'hold'); }, HOLD_MS) };
    });
    c.addEventListener('pointermove', (e) => {
      const p = this.fingers.get(e.pointerId);
      if (!p) return;
      if (this.press) {
        if (Math.hypot(e.clientX - this.press.x, e.clientY - this.press.y) < DRAG_PX) return;
        this.dropPress();
      }
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      if (this.fingers.size === 1) {
        const r = this.radius() * 0.95;
        this.spin = [dx / r, dy / r];
        this.movedAt = performance.now();
        this.roll(this.spin[0], this.spin[1]);
      } else {
        const d = this.spread();
        if (this.pinch > 0 && d > 0) this.zoomBy(d / this.pinch);
        this.pinch = d;
      }
    });
    const lift = (e: PointerEvent) => {
      if (!this.fingers.delete(e.pointerId)) return;
      this.pinch = this.spread();
      if (performance.now() - this.movedAt > 60 || this.reduced.matches) this.spin = [0, 0];
      const press = this.press;
      this.dropPress();
      if (press && e.type === 'pointerup') this.act(press.hit, 'tap');
    };
    c.addEventListener('pointerup', lift);
    c.addEventListener('pointercancel', lift);
    c.addEventListener('lostpointercapture', lift);
    addEventListener('blur', () => { this.fingers.clear(); this.dropPress(); });
    c.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      // Some browsers also call a Ctrl+click a right-click. It has been dealt with above.
      if (performance.now() - this.ctrlAt < 500) return;
      if (e.button === 2 && !this.fingers.size) this.act(this.pick(e), 'hold');
    });
    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.zoomBy(Math.exp(-(e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY) * 0.0012));
    }, { passive: false });
    c.addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const steps: Record<string, [number, number]> = { ArrowLeft: [0.16, 0], ArrowRight: [-0.16, 0], ArrowUp: [0, 0.16], ArrowDown: [0, -0.16] };
      const step = steps[e.key], key = e.key.toLowerCase();
      if (step) {
        const before = this.middle();
        this.swing = null;
        this.spin = [0, 0];
        this.roll(...step);
        const now = this.middle();
        if (now !== before) this.onMiddle(now);
      } else if (key === 'n' || key === 'p') this.onJump(key === 'n' ? 1 : -1);
      else if (key === 'enter' || key === ' ' || key === 'f') {
        if (this.canPlay()) this.onKey(this.middle(), key === 'f' ? 'hold' : 'tap');
      } else if (key === '+' || key === '=') this.zoomBy(1.1);
      else if (key === '-') this.zoomBy(0.9);
      else return;
      e.preventDefault();
      this.cursor = !this.board.won;
      this.redraw();
    });
    c.addEventListener('blur', () => { this.cursor = false; this.redraw(); });
  }

  // ---------- drawing ----------

  private frame() {
    const t = performance.now(), dt = Math.min(0.05, (t - this.last) / 1000);
    this.last = t;
    if (!this.board || !this.w) return;
    const still = this.reduced.matches, held = this.fingers.size > 0;
    if (this.swing) {
      const k = Math.min(1, (t - this.swing.at) / TURN_MS), e = 1 - (1 - k) ** 3;
      this.turn = mul(about(this.swing.axis, this.swing.angle * e), this.swing.from);
      if (k === 1) this.swing = null;
      this.redraw();
    }
    if (!held && Math.hypot(...this.spin) > 0.0004) {
      this.roll(this.spin[0], this.spin[1]);
      const keep = Math.pow(GLIDE, dt * 60);
      this.spin = [this.spin[0] * keep, this.spin[1] * keep];
    }
    if (this.board.won) {
      if (!still && !held && t > this.bloomAt) this.roll(this.spinRate * dt * 60, 0); // a slow turn in bloom
      if (Math.abs(this.rise - RAISED) > 0.001) { this.rise += (RAISED - this.rise) * (still ? 1 : 1 - Math.pow(0.95, dt * 60)); this.redraw(); }
      if (t < this.bloomAt + 4000) this.redraw();
    } else if (this.openAt.some((a) => a && t < a + 560) || [...this.flagAt.values()].some((a) => a && t < a + 300)) this.redraw();
    if (!still && (this.hint || !this.board.started || this.ambient || this.petals.length)) { this.drift(dt); this.redraw(); }
    if (this.dirty) { this.dirty = false; this.draw(t); }
  }

  private drift(dt: number) {
    if (this.ambient && !this.motes.length) {
      this.motes = Array.from({ length: 16 }, (_, i) => ({ x: Math.random() * this.w, y: Math.random() * this.h, vx: (Math.random() - 0.5) * 9, vy: -3 - Math.random() * 7, size: 1.4 + Math.random() * 2.2, spin: Math.random() * 6, color: this.look.petals[i % this.look.petals.length], life: 1 }));
    }
    for (const m of this.motes) {
      m.x = (m.x + m.vx * dt + this.w) % this.w;
      m.y = (m.y + m.vy * dt + this.h) % this.h;
    }
    for (const p of this.petals) {
      p.life += dt * 0.42;
      if (p.life < 0) continue;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vy += 55 * dt; p.vx *= 1 - 0.7 * dt; p.vy *= 1 - 0.5 * dt;
      p.spin += dt * 2;
    }
    if (this.petals.length) this.petals = this.petals.filter((p) => p.life < 1);
  }

  /**
   * Light on a tile's edges, from the top left. A covered tile (open = 0) is
   * raised: bright where it faces the light and shaded where it doesn't. An
   * opened one (open = 1) is sunk, so it is the other way round, and fainter.
   */
  private bevel(points: [number, number][], open: number) {
    const { g } = this, sunk = open > 0.5, cut = sunk ? 0.07 : 0.15;
    const mx = points.reduce((s, p) => s + p[0], 0) / points.length, my = points.reduce((s, p) => s + p[1], 0) / points.length;
    const inner = points.map(([x, y]) => [x + (mx - x) * cut, y + (my - y) * cut]);
    const bright = this.dark ? 0.24 : 0.42, deep = this.dark ? 0.36 : 0.17;
    points.forEach((p, j) => {
      const k = (j + 1) % points.length, q = points[k];
      const nx = (p[0] + q[0]) / 2 - mx, ny = (p[1] + q[1]) / 2 - my;
      let lit = (-nx * 0.5 - ny * 0.87) / (Math.hypot(nx, ny) || 1); // 1 towards the light, -1 away
      if (sunk) lit *= -0.6;
      g.fillStyle = lit > 0 ? `rgba(255,255,255,${(lit * bright).toFixed(3)})` : `rgba(45,32,24,${(-lit * deep).toFixed(3)})`;
      g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.lineTo(inner[k][0], inner[k][1]); g.lineTo(inner[j][0], inner[j][1]); g.closePath(); g.fill();
    });
  }

  /** One light over the whole ball: a glow at the top left and a soft turn into shade at the rim. */
  private softLight(cx: number, cy: number, rad: number) {
    const { g } = this;
    g.save();
    g.beginPath(); g.arc(cx, cy, rad * 1.002, 0, 7); g.clip();
    const glow = g.createRadialGradient(cx - rad * 0.38, cy - rad * 0.46, 0, cx - rad * 0.38, cy - rad * 0.46, rad * 0.95);
    glow.addColorStop(0, `rgba(255,250,235,${this.dark ? 0.1 : 0.2})`); glow.addColorStop(1, 'rgba(255,250,235,0)');
    g.fillStyle = glow; g.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
    const turn = g.createRadialGradient(cx - rad * 0.1, cy - rad * 0.14, rad * 0.62, cx, cy, rad);
    const c = this.dark ? '0,0,0' : '58,38,28', k = this.dark ? 0.42 : 0.26;
    turn.addColorStop(0, `rgba(${c},0)`); turn.addColorStop(0.6, `rgba(${c},${k * 0.28})`); turn.addColorStop(1, `rgba(${c},${k})`);
    g.fillStyle = turn; g.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
    g.restore();
  }

  private draw(t: number) {
    const { g, w, h, turn, look, board } = this;
    const { tiles, mine, num, start } = board.level;
    const skin = look[this.dark ? 'dark' : 'light'];
    const nums = numberColors(skin, this.dark, this.contrast);
    const lit: RGB = this.dark ? [255, 243, 220] : [255, 255, 255], dim: RGB = this.dark ? [11, 10, 12] : [70, 56, 52];
    const still = this.reduced.matches;
    const rad = this.radius(), f = this.focal(), cx = w / 2;
    const cy = h * this.rise + (this.ambient && !still && !this.fingers.size ? Math.sin(t / 900) * 2.5 : 0);
    const at = (v: V3, r: number): [number, number] => { const k = f / (EYE - v[2] * r); return [cx + v[0] * r * k, cy - v[1] * r * k]; };
    g.clearRect(0, 0, w, h);

    if (this.ambient && !still) for (const m of this.motes) {
      g.fillStyle = css(m.color, this.dark ? 0.5 : 0.7);
      g.beginPath(); g.arc(m.x, m.y, m.size, 0, 7); g.fill();
    }

    // Soft shadow underneath
    g.save(); g.translate(cx, h * this.rise + rad * 1.04); g.scale(1, 0.1);
    const shadow = g.createRadialGradient(0, 0, 0, 0, 0, rad * 0.8);
    shadow.addColorStop(0, this.dark ? 'rgba(0,0,0,.5)' : 'rgba(80,58,34,.28)'); shadow.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = shadow; g.fillRect(-rad, -rad, rad * 2, rad * 2); g.restore();

    const ball = () => {
      const r = rad * SUNK, c = g.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.1, cx, cy, r);
      c.addColorStop(0, css(skin.core)); c.addColorStop(1, css(mix(skin.core, dim, 0.4)));
      g.fillStyle = c; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill();
    };

    const size = Math.sqrt((4 * Math.PI) / tiles.length); // rough tile width, in radii
    const px = rad * size;
    const pulse = still ? 0.7 : 0.5 + 0.5 * Math.sin(t / 260);
    const seen = tiles.map((tile) => ({ tile, n: turned(turn, tile.n) })).filter((s) => s.n[2] > -0.3).sort((a, b) => a.n[2] - b.n[2]); // far to near
    const cursor = this.cursor ? this.middle() : -1;
    const glows = this.hint ? this.hint.on : board.started || board.won ? [] : [start];
    const whys = this.hint ? this.hint.why : [];
    g.lineJoin = 'round';

    // When each flag was planted. Those already there when a sphere is loaded don't pop up.
    if (this.flagsFor !== board.level) { this.flagsFor = board.level; this.flagAt.clear(); board.flag.forEach((on, i) => on && this.flagAt.set(i, 0)); }
    board.flag.forEach((on, i) => { if (!on) this.flagAt.delete(i); else if (!this.flagAt.has(i)) this.flagAt.set(i, t); });

    // The finished themes: the graphics chip draws the tiles, and only the marks are drawn here.
    const art = look.art, solid = art !== undefined && this.ball.ready(art);
    const opening = (i: number) => {
      const k = board.open[i] ? clamp((t - this.openAt[i]) / 300, 0, 1) : 0;
      return still ? Number(board.open[i]) : k * k * (3 - 2 * k);
    };
    if (solid) {
      const states = tiles.map((tile): TileState => ({ open: opening(tile.id), glow: glows.includes(tile.id) ? 1 : 0, mark: tile.id === cursor ? 2 : whys.includes(tile.id) ? 1 : 0 }));
      const scale = this.canvas.width / w, middle = h * this.rise;
      this.ball.draw(tiles, states, turn, art, this.dark, pulse, EYE, { x: cx * scale, y: middle * scale, focal: f * scale }, this.canvas.width, this.canvas.height);
      g.drawImage(this.ball.canvas, 0, cy - middle, w, h);
    }

    const small = clamp(1.16 - size * 0.9, 0.62, 0.96); // marks take up less of a big tile
    const standing: (() => void)[] = []; // flags stand up in front of the numbers near them
    let behind = true; // tiles past the rim go behind the ball
    for (const { tile, n } of seen) {
      if (behind && n[2] > 0.06) { if (!solid) ball(); behind = false; }
      const i = tile.id, isOpen = board.open[i], pent = tile.near.length === 5;
      const e = opening(i); // 0 covered, 1 open
      const r = 1 - (1 - SUNK) * e;
      const corners = tile.corners.map((v) => turned(turn, [v[0] + (tile.n[0] - v[0]) * 0.085, v[1] + (tile.n[1] - v[1]) * 0.085, v[2] + (tile.n[2] - v[2]) * 0.085]));
      const light = Math.max(0, n[0] * -0.42 + n[1] * 0.55 + n[2] * 0.72);
      const shadeOf = (c: RGB, amount = 1) => (light > 0.75 ? mix(c, lit, (light - 0.75) * 0.75 * amount) : mix(c, dim, (0.75 - light) * skin.shade * 1.5 * amount));

      if (e < 1 && !solid) { // the edge of a raised tile
        g.fillStyle = css(shadeOf(pent ? skin.pentSide : skin.side));
        corners.forEach((v, j) => {
          const next = corners[(j + 1) % corners.length];
          g.beginPath(); g.moveTo(...at(v, SUNK)); g.lineTo(...at(next, SUNK)); g.lineTo(...at(next, r)); g.lineTo(...at(v, r)); g.closePath(); g.fill();
        });
      }
      if (!solid) {
      const top = mix(pent ? skin.pent : (i * 7) % 3 ? skin.tile : skin.tile2, pent ? skin.openPent : skin.open, e);
      const color = css(shadeOf(top, isOpen ? 0.42 : 1));
      g.beginPath(); for (const v of corners) g.lineTo(...at(v, r)); g.closePath();
      g.fillStyle = g.strokeStyle = color; g.lineWidth = px * 0.05; g.fill(); g.stroke();
      // A restrained studio-light gradient on covered faces. Marks, revealed
      // states and hit geometry are unchanged; no extra geometry or assets.
      if (!isOpen && n[2] > 0.08) {
        const screen = corners.map((v) => at(v, r));
        const xs = screen.map(p => p[0]), ys = screen.map(p => p[1]);
        const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
        if (x1 > x0 && y1 > y0) {
          const sheen = g.createLinearGradient(x0, y0, x1, y1);
          sheen.addColorStop(0, 'rgba(255,255,255,.13)');
          sheen.addColorStop(.45, 'rgba(255,255,255,.025)');
          sheen.addColorStop(1, 'rgba(0,0,0,.075)');
          g.fillStyle = sheen; g.fill();
        }
      }
      if (n[2] > 0.08) {
        this.bevel(corners.map((v) => at(v, r)), e);
        g.beginPath(); for (const v of corners) g.lineTo(...at(v, r)); g.closePath(); // the tile again, for the outlines below
      }
      if (glows.includes(i)) { g.fillStyle = this.dark ? `rgba(255,244,205,${0.25 + 0.5 * pulse})` : `rgba(246,190,86,${0.7 + 0.28 * pulse})`; g.fill(); g.strokeStyle = this.dark ? GLOW : '#ffdf96'; g.lineWidth = px * 0.07; g.stroke(); }
      if (whys.includes(i) && i !== cursor) { g.strokeStyle = this.dark ? '#eba65d' : '#d47c26'; g.lineWidth = px * 0.085; g.stroke(); }
      if (i === cursor) { // two lines, so it can't be taken for a hint's
        g.strokeStyle = this.dark ? '#f39560' : '#c24a28'; g.lineWidth = px * 0.085; g.stroke();
        const ring = corners.map((v) => at([v[0] + (n[0] - v[0]) * 0.26, v[1] + (n[1] - v[1]) * 0.26, v[2] + (n[2] - v[2]) * 0.26], r));
        g.beginPath(); for (const p of ring) g.lineTo(...p); g.closePath(); g.lineWidth = px * 0.045; g.stroke();
      }
      }

      // Artwork lies on the tile, turned so it always reads upright.
      const bloom = board.won && mine[i];
      const show = bloom || board.flag[i] ? 1 : isOpen ? e : 0;
      if (!show || n[2] < 0.3) continue;
      const u: V3 = [-n[0] * n[1], 1 - n[1] * n[1], -n[2] * n[1]], l = Math.hypot(...u);
      const up: V3 = [u[0] / l, u[1] / l, u[2] / l];
      const right: V3 = [up[1] * n[2] - up[2] * n[1], up[2] * n[0] - up[0] * n[2], up[0] * n[1] - up[1] * n[0]];
      const [ox, oy] = at(n, r), z = (size * f) / (EYE - n[2]) / 100;
      g.save();
      g.transform(right[0] * z, -right[1] * z, -up[0] * z, up[1] * z, ox, oy);
      g.globalAlpha = show;
      const grown = clamp((t - this.bloomAt - ((i * 37) % 22) * 90) / 900, 0, 1), planted = still ? 1 : clamp((t - (this.flagAt.get(i) ?? 0)) / 260, 0, 1);
      const flower = bloom && art && look.blooms ? picture(look.blooms[i % look.blooms.length], () => this.redraw()) : null;
      const pennant = !bloom && !board.hit[i] && board.flag[i] && art ? picture('flag', () => this.redraw()) : null;
      if (flower) drawFlower(g, flower, i, grown);
      else if (bloom) drawBloom(g, look.bloom, i, grown, look.petals);
      else if (board.hit[i]) {
        const k = still ? 1 : clamp((t - this.openAt[i]) / 520, 0, 1), burst = art && look.burst ? picture(look.burst, () => this.redraw()) : null;
        if (burst) drawBurst(g, burst, i, k, this.dark);
        else drawMine(g, skin.flag, k);
      }
      else if (pennant) {
        drawFlagShadow(g, planted);
        // Its foot stays on the tile, however far that is turned; the pole stands straight up.
        const [fx, fy] = FLAG_FOOT;
        standing.push(() => {
          g.save();
          g.translate(ox + (right[0] * fx - up[0] * fy) * z, oy + (up[1] * fy - right[1] * fx) * z); g.scale(z, z);
          g.globalAlpha = clamp((n[2] - 0.3) * 8, 0, 1);
          drawFlagPicture(g, pennant, planted);
          g.restore();
        });
      } else if (board.flag[i]) drawFlag(g, skin.flag, planted);
      else if (num[i] && art) drawPlainNumber(g, num[i], nums[num[i] - 1], this.dark, small / 0.86);
      else if (num[i]) drawNumber(g, num[i], nums[num[i] - 1]);
      g.restore();
    }

    for (const flag of standing) flag();
    if (!solid) this.softLight(cx, cy, rad);

    for (const p of this.petals) {
      if (p.life < 0) continue;
      g.save(); g.translate(p.x, p.y); g.rotate(p.spin); g.globalAlpha = Math.min(1, (1 - p.life) * 2);
      g.fillStyle = css(p.color); g.beginPath(); g.ellipse(0, 0, p.size, p.size * 0.55, 0, 0, 7); g.fill(); g.restore();
    }
  }
}

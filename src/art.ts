import { css, mix } from './themes.ts';
import type { RGB } from './themes.ts';

/**
 * Everything drawn on top of a tile. Each picture is drawn around 0,0 on a tile
 * about 100 units wide, with y pointing down; sphere-view.ts tilts it into place.
 */
export type BloomKind = 'flower' | 'daisy' | 'candy' | 'leaf' | 'snow' | 'lotus' | 'star';
type Pen = CanvasRenderingContext2D;

const WHITE: RGB = [255, 255, 255];
const PLUM: RGB = [60, 30, 40];
export const NUMBER_FONT = '700 62px "Source Serif 4", "Times New Roman", serif';

/** The clear, plain numbers on a finished theme, pressed a little into the tile. */
export const PLAIN_FONT = '640 60px "Cozy Manrope", system-ui, sans-serif';
/** `scale` makes them smaller where the tiles are big, so a small sphere isn't all numbers. */
export function drawPlainNumber(g: Pen, n: number, color: RGB, dark: boolean, scale: number) {
  g.scale(scale, scale);
  g.font = PLAIN_FONT;
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  const text = String(n);
  g.fillStyle = dark ? 'rgba(0,0,0,.45)' : 'rgba(255,255,255,.9)'; g.fillText(text, 0, dark ? 20.4 : 22.8);
  g.fillStyle = css(mix(color, dark ? WHITE : [20, 12, 10], dark ? 0.3 : 0.4)); g.fillText(text, 0, 21);
  g.fillStyle = css(color); g.fillText(text, 0, 21.6);
}

/** Pictures from public/art, loaded the first time they're asked for. Null until one has arrived. */
const pictures = new Map<string, HTMLImageElement>();
export function picture(name: string, arrived: () => void) {
  let image = pictures.get(name);
  if (!image) {
    pictures.set(name, image = new Image());
    image.onload = arrived;
    image.src = `${import.meta.env.BASE_URL}art/${name}.webp`;
  }
  return image.complete && image.naturalWidth ? image : null;
}
const spring = (k: number) => 1 + 2.4 * (k - 1) ** 3 + 1.4 * (k - 1) ** 2; // a small overshoot as it lands

/** The shadow a standing flag throws across its tile, from the light at the top left. */
export function drawFlagShadow(g: Pen, k: number) {
  if (k <= 0) return;
  g.globalAlpha *= Math.min(1, k * 1.4);
  g.fillStyle = 'rgba(16,20,10,.13)';
  for (const w of [9, 6, 3.5]) {
    g.beginPath(); g.ellipse(-9, 31, 9 + w * 0.5, 4 + w * 0.3, 0, 0, 7); g.fill();
    g.beginPath(); g.moveTo(-10 - w / 2, 30); g.lineTo(20, 10 - w / 2); g.lineTo(40, 11); g.lineTo(22, 23 + w / 2); g.lineTo(-8, 33 + w / 3); g.closePath(); g.fill();
  }
}
/** Where the modelled flag stands on its tile. */
export const FLAG_FOOT = [-9, 32] as const;
/** The modelled flag, drawn up from its foot. It stands up, so it isn't tilted with its tile. */
export function drawFlagPicture(g: Pen, image: HTMLImageElement, k: number) {
  if (k <= 0) return;
  const e = spring(k);
  g.scale(0.7 + 0.3 * e, e);
  g.drawImage(image, -20, -88, 72, 90);
}
/** A modelled opened mine: earth thrown up round a flower that withered. `k` runs 0 to 1 as it bursts. */
export function drawBurst(g: Pen, image: HTMLImageElement, i: number, k: number, dark: boolean) {
  if (k <= 0) return;
  const e = spring(k), heat = dark ? '255,150,90' : '196,72,36';
  const glow = g.createRadialGradient(0, 0, 18, 0, 0, 50); // keeps the dark earth clear of a dark tile
  glow.addColorStop(0, `rgba(${heat},${(dark ? 0.5 : 0.34) * Math.min(1, k * 2)})`); glow.addColorStop(1, `rgba(${heat},0)`);
  g.fillStyle = glow; g.beginPath(); g.arc(0, 0, 50, 0, 7); g.fill();
  g.rotate(i * 2.4);
  if (k < 1) for (let p = 0; p < 16; p++) { // crumbs flying out
    const a = p * 2.4 + i, far = (18 + (p * 37) % 34) * Math.sqrt(k);
    g.fillStyle = `rgba(74,50,34,${((1 - k) * 0.9).toFixed(3)})`;
    g.beginPath(); g.arc(Math.cos(a) * far, Math.sin(a) * far, 1.6 + (p % 3), 0, 7); g.fill();
  }
  g.scale(e, e); g.globalAlpha *= Math.min(1, k * 3);
  g.shadowColor = 'rgba(16,14,8,.35)'; g.shadowBlur = 4; g.shadowOffsetY = 2;
  g.drawImage(image, -45, -45, 90, 90);
}
/** A modelled flower, opening. */
export function drawFlower(g: Pen, image: HTMLImageElement, i: number, k: number) {
  if (k <= 0) return;
  const e = 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2;
  g.scale(e, e); g.rotate(i + (1 - k) * -1.2);
  g.shadowColor = 'rgba(16,20,10,.45)'; g.shadowBlur = 5; g.shadowOffsetY = 3;
  g.drawImage(image, -44, -44, 88, 88);
}

export function drawNumber(g: Pen, n: number, color: RGB) {
  g.fillStyle = css(color);
  g.font = NUMBER_FONT;
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  g.fillText(String(n), 0, 21);
}

/** A pennant in the wind on a little brass-topped pole. `k` runs 0 to 1 as it is planted. */
export function drawFlag(g: Pen, color: RGB, k = 1) {
  if (k <= 0) return;
  const e = 1 + 2.4 * (k - 1) ** 3 + 1.4 * (k - 1) ** 2; // a small overshoot as it lands
  g.translate(0, 32); g.scale(0.6 + 0.4 * e, e); g.translate(0, -32);
  g.lineCap = g.lineJoin = 'round';
  // its shadow on the tile, and the spot it stands in
  g.fillStyle = 'rgba(30,20,16,.26)';
  g.beginPath(); g.ellipse(-4, 33, 21, 5.5, -0.06, 0, 7); g.fill();

  const cloth = () => {
    g.beginPath(); g.moveTo(-13, -31);
    g.bezierCurveTo(-2, -39, 8, -25, 33, -31);
    g.lineTo(23, -16); g.lineTo(34, -2);
    g.bezierCurveTo(10, 5, 0, -8, -13, 1);
    g.closePath();
  };
  const pole = () => { g.beginPath(); g.moveTo(-14, 32); g.lineTo(-14, -35); };
  // one pale outline around everything keeps it clear on any tile
  g.strokeStyle = '#fffaf3';
  g.lineWidth = 7; cloth(); g.stroke();
  g.lineWidth = 12; pole(); g.stroke();

  const deep = mix(color, PLUM, 0.42);
  cloth();
  const folds = g.createLinearGradient(-13, 0, 34, 0);
  folds.addColorStop(0, css(mix(color, PLUM, 0.22))); folds.addColorStop(0.24, css(mix(color, WHITE, 0.2)));
  folds.addColorStop(0.58, css(mix(color, PLUM, 0.2))); folds.addColorStop(0.82, css(mix(color, WHITE, 0.14))); folds.addColorStop(1, css(color));
  g.fillStyle = folds; g.fill();
  g.strokeStyle = css(deep, 0.55); g.lineWidth = 1.6; g.stroke();

  g.strokeStyle = '#6f5140'; g.lineWidth = 6; pole(); g.stroke();
  g.strokeStyle = '#b18d6c'; g.lineWidth = 2.2; g.beginPath(); g.moveTo(-15.2, 31); g.lineTo(-15.2, -33); g.stroke();
  g.fillStyle = '#fffaf3'; g.beginPath(); g.arc(-14, -37, 7.6, 0, 7); g.fill();
  g.fillStyle = '#e0a63c'; g.beginPath(); g.arc(-14, -37, 5.4, 0, 7); g.fill();
  g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.arc(-15.8, -38.8, 1.9, 0, 7); g.fill();
}

/**
 * A mine that was opened: a puff of pollen and a bud that wilted before it could
 * bloom, as the mines left alone do when the sphere is cleared. `k` runs 0 to 1
 * as it droops.
 */
export function drawMine(g: Pen, color: RGB, k = 1) {
  if (k <= 0) return;
  const e = 1 + 2.4 * (k - 1) ** 3 + 1.4 * (k - 1) ** 2; // a small overshoot as the pollen puffs out
  g.lineJoin = g.lineCap = 'round';
  // the tile darkens, so an opened mine stands out from a distance
  const shade = g.createRadialGradient(0, 0, 10, 0, 0, 48);
  shade.addColorStop(0, 'rgba(66,40,54,.62)'); shade.addColorStop(0.62, 'rgba(66,40,54,.4)'); shade.addColorStop(1, 'rgba(66,40,54,0)');
  g.fillStyle = shade; g.beginPath(); g.arc(0, 0, 48, 0, 7); g.fill();

  // pollen: a soft cloud, with grains drifting off it
  g.save(); g.scale(e, e);
  g.fillStyle = 'rgba(250,220,140,.34)';
  for (let p = 0; p < 8; p++) { const a = p * 0.785 + 0.2; g.beginPath(); g.arc(Math.cos(a) * 23, Math.sin(a) * 23, 13 + (p % 3) * 2, 0, 7); g.fill(); }
  g.fillStyle = '#fbd977';
  for (let p = 0; p < 13; p++) { const a = p * 2.4, r = 25 + (p * 7) % 17; g.beginPath(); g.arc(Math.cos(a) * r, Math.sin(a) * r, 1.8 + (p % 3) * 0.8, 0, 7); g.fill(); }
  g.restore();

  // the stem bends over as it wilts, with the closed bud hanging from its tip
  const bend = k * k * (3 - 2 * k), tipX = 2 + 17 * bend, tipY = -27 + 15 * bend;
  const stem = () => { g.beginPath(); g.moveTo(-11, 34); g.bezierCurveTo(-15, 6, -13 + 6 * bend, -34, tipX, tipY); };
  const leaf = () => { g.beginPath(); g.moveTo(-13, 17); g.bezierCurveTo(-23, 8, -33, 15, -34, 29); g.bezierCurveTo(-26, 29, -17, 27, -13, 17); g.closePath(); };
  const faded = mix(color, [122, 92, 98], 0.42);
  const bud = (grow: number) => {
    g.beginPath(); g.moveTo(0, -3 - grow);
    g.bezierCurveTo(15 + grow, -1, 15 + grow, 19, 2, 31 + grow);
    g.bezierCurveTo(-14 - grow, 20, -15 - grow, 0, 0, -3 - grow); g.closePath();
  };
  // one pale outline around everything keeps it clear on any tile, like the flag's
  const hang = () => { g.translate(tipX, tipY); g.rotate(-2.6 + 2.45 * bend); };
  g.strokeStyle = g.fillStyle = '#fffaf3';
  g.lineWidth = 11; stem(); g.stroke(); g.lineWidth = 6; leaf(); g.stroke();
  g.save(); hang(); bud(3.4); g.fill(); g.restore();

  g.fillStyle = '#7d8f5f'; leaf(); g.fill();
  g.strokeStyle = '#5c6f47'; g.lineWidth = 5.4; stem(); g.stroke();
  g.save(); hang();
  const folds = g.createLinearGradient(-13, 0, 14, 0);
  folds.addColorStop(0, css(mix(faded, PLUM, 0.34))); folds.addColorStop(0.45, css(mix(faded, WHITE, 0.16))); folds.addColorStop(1, css(mix(faded, PLUM, 0.2)));
  g.fillStyle = folds; bud(0); g.fill();
  g.strokeStyle = css(mix(faded, PLUM, 0.55), 0.8); g.lineWidth = 1.8; // where the petals are still folded
  g.beginPath(); g.moveTo(-3, 5); g.bezierCurveTo(-7, 14, -4, 22, 2, 30); g.moveTo(5, 5); g.bezierCurveTo(9, 13, 7, 22, 2, 30); g.stroke();
  g.fillStyle = '#5c6f47'; g.beginPath(); g.moveTo(-11, 3); g.quadraticCurveTo(-7, -9, 0, -8); g.quadraticCurveTo(8, -9, 11, 3); g.lineTo(5, 2); g.lineTo(0, 8); g.lineTo(-5, 2); g.closePath(); g.fill();
  g.restore();
}

const around = (g: Pen, n: number, offset: number, draw: () => void) => {
  for (let p = 0; p < n; p++) { g.save(); g.rotate((p + offset) * 2 * Math.PI / n); draw(); g.restore(); }
};
const petal = (g: Pen, reach: number, width: number, height: number) => {
  g.beginPath(); g.ellipse(0, -reach, width, height, 0, 0, 7); g.fill();
};
/** A pointed petal or leaf from the middle out to `len`. */
const blade = (g: Pen, len: number, w: number) => {
  g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(w, -len * 0.3, w, -len * 0.75, 0, -len); g.bezierCurveTo(-w, -len * 0.75, -w, -len * 0.3, 0, 0); g.fill();
};
const disc = (g: Pen, r: number, color: string) => { g.fillStyle = color; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); };

/** What a mine turns into. `k` runs 0 to 1 as it opens; `i` varies its color and shape. */
export function drawBloom(g: Pen, kind: BloomKind, i: number, k: number, petals: RGB[]) {
  if (k <= 0) return;
  const e = 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2; // a small overshoot as it opens
  g.scale(e, e);
  g.rotate((1 - k) * -1.2);
  const color = petals[i % petals.length];
  const deep = css(mix(color, PLUM, 0.16)), soft = css(mix(color, WHITE, 0.22));
  switch (kind) {
    case 'flower': {
      g.rotate(i);
      const n = 5 + i % 3;
      g.fillStyle = deep; around(g, n, 0, () => petal(g, 23, 15, 20));
      g.fillStyle = soft; around(g, n, 0.5, () => petal(g, 18, 12, 16));
      disc(g, 10, '#f7dd8f');
      break;
    }
    case 'daisy': {
      g.rotate(i);
      g.fillStyle = deep; around(g, 11, 0, () => petal(g, 26, 7.5, 16));
      g.fillStyle = css(mix(color, WHITE, 0.35)); around(g, 11, 0.5, () => petal(g, 24, 6.5, 15));
      disc(g, 13, '#d9962f'); disc(g, 10, '#f2bd4b');
      break;
    }
    case 'candy': {
      disc(g, 37, deep); disc(g, 34, css(color));
      g.fillStyle = '#fff8f2';
      around(g, 6, i / 7, () => { g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(16, -12, 10, -32.5); g.arc(0, 0, 34, -1.27, -0.77); g.quadraticCurveTo(24, -6, 0, 0); g.fill(); });
      disc(g, 5, css(color));
      g.fillStyle = 'rgba(255,255,255,.45)'; g.beginPath(); g.ellipse(-13, -19, 11, 5, -0.7, 0, 7); g.fill();
      break;
    }
    case 'leaf': {
      g.rotate((i % 8) * 0.4 - 1.4);
      g.translate(0, 16);
      g.strokeStyle = deep; g.lineWidth = 4; g.lineCap = 'round';
      g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 18); g.stroke();
      for (const [turn, len, w] of [[-1.75, 28, 13], [1.75, 28, 13], [-0.85, 41, 17], [0.85, 41, 17], [0, 52, 19]]) {
        g.save(); g.rotate(turn);
        g.fillStyle = turn ? css(color) : soft; blade(g, len, w);
        g.lineWidth = 1.8; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -len * 0.8); g.stroke();
        g.restore();
      }
      break;
    }
    case 'snow': {
      g.rotate(i * 0.3);
      for (const [w, c] of [[11, 'rgba(58,98,126,.6)'], [5, css(color)]] as const) {
        g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round';
        around(g, 6, 0, () => {
          g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -35);
          g.moveTo(0, -18); g.lineTo(9, -27); g.moveTo(0, -18); g.lineTo(-9, -27);
          g.stroke();
        });
      }
      break;
    }
    case 'lotus': {
      g.translate(0, 14);
      g.fillStyle = '#5f8a76'; g.beginPath(); g.ellipse(0, 10, 38, 11, 0, 0, 7); g.fill();
      for (const [turn, len, c] of [[-1.25, 38, deep], [1.25, 38, deep], [-0.75, 44, css(color)], [0.75, 44, css(color)], [-0.32, 47, soft], [0.32, 47, soft], [0, 44, css(mix(color, WHITE, 0.45))]] as const) {
        g.save(); g.rotate(turn); g.fillStyle = c; blade(g, len, 13); g.strokeStyle = 'rgba(150,80,95,.35)'; g.lineWidth = 1.2; g.stroke(); g.restore();
      }
      break;
    }
    case 'star': {
      g.rotate(i * 0.5);
      const glow = g.createRadialGradient(0, 0, 4, 0, 0, 46);
      glow.addColorStop(0, css(color, 0.75)); glow.addColorStop(1, css(color, 0));
      g.fillStyle = glow; g.fillRect(-46, -46, 92, 92);
      g.beginPath();
      for (let p = 0; p < 10; p++) { const r = p % 2 ? 15 : 34, a = p * Math.PI / 5; g.lineTo(Math.sin(a) * r, -Math.cos(a) * r); }
      g.closePath();
      g.fillStyle = css(mix(color, WHITE, 0.75)); g.fill();
      g.strokeStyle = css(color); g.lineWidth = 5; g.lineJoin = 'round'; g.stroke();
      break;
    }
  }
}

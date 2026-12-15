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

export function drawNumber(g: Pen, n: number, color: RGB) {
  g.fillStyle = css(color);
  g.font = NUMBER_FONT;
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  g.fillText(String(n), 0, 21);
}

export function drawFlag(g: Pen, color: RGB) {
  g.lineCap = g.lineJoin = 'round';
  g.strokeStyle = '#fffaf3'; g.lineWidth = 6;
  g.beginPath(); g.moveTo(-12, 27); g.lineTo(-12, -27); g.stroke();
  g.fillStyle = css(color); g.lineWidth = 3;
  g.beginPath(); g.moveTo(-9, -28); g.quadraticCurveTo(10, -26, 25, -13); g.quadraticCurveTo(8, -4, -9, 1); g.closePath(); g.fill(); g.stroke();
}

export function drawMine(g: Pen, color: RGB) {
  g.strokeStyle = g.fillStyle = css(color);
  g.lineWidth = 6; g.lineCap = 'round';
  for (let a = 0; a < 8; a++) {
    const x = Math.cos(a * Math.PI / 4), y = Math.sin(a * Math.PI / 4);
    g.beginPath(); g.moveTo(x * 14, y * 14); g.lineTo(x * 26, y * 26); g.stroke();
  }
  g.beginPath(); g.arc(0, 0, 17, 0, 7); g.fill();
  g.fillStyle = 'rgba(255,255,255,.65)';
  g.beginPath(); g.arc(-6, -6, 4, 0, 7); g.fill();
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

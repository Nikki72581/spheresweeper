import type { BloomKind } from './art';
import type { Material } from './ball';

/**
 * A theme bundles the whole look into one choice: the tiles, the numbers, what
 * mines turn into when a sphere is cleared, and the scenery behind it (at the
 * end of style.css, set by data-look). The ids match Untangle's themes.
 * Light/dark appearance is chosen separately and applies on top of any theme.
 *
 * To restyle a theme, change its colors here. To redraw a flag, mine or bloom,
 * see art.ts.
 */
export type LookId = 'classic' | 'garden' | 'candy' | 'cabin' | 'winter' | 'zen' | 'neon';
export type RGB = [number, number, number];

export interface Skin {
  /** Covered hexagons, in two close shades so the surface isn't flat. */
  tile: RGB; tile2: RGB;
  /** Covered pentagons. */
  pent: RGB;
  /** The edge of a raised tile. */
  side: RGB; pentSide: RGB;
  /** Opened tiles. */
  open: RGB; openPent: RGB;
  /** The ball showing between the tiles. */
  core: RGB;
  /** Numbers 1 to 6. */
  nums: RGB[];
  flag: RGB;
  /** How strongly the far side falls into shade. */
  shade: number;
}

export interface Look {
  id: LookId;
  name: string;
  description: string;
  bloom: BloomKind;
  /** Colors of the blooms and drifting motes. */
  petals: RGB[];
  /** The finished artwork: a 3D sphere, a modelled flag and bolder numbers. */
  art?: Material;
  /** Pictures of what the mines turn into, when there is `art`. */
  blooms?: string[];
  /** The picture of an opened mine, when there is `art`. */
  burst?: string;
  light: Skin;
  dark: Skin;
}

const rgb = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
export const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const css = (c: RGB, alpha = 1) => `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${alpha})`;

const LIGHT_NUMS = ['#2f6f62', '#b4562b', '#6f5a9c', '#a6436c', '#2d5f85', '#3c3a36'];
const DARK_NUMS = ['#9bd0c3', '#f0a777', '#c3b3e6', '#ee9dbd', '#9cc6e6', '#ece3d6'];
/** Okabe–Ito based: told apart with every common type of colour blindness. */
const CONTRAST = { light: ['#005f8f', '#a94400', '#00694d', '#8c3a72', '#5c4a00', '#000000'].map(rgb), dark: ['#7cc8f2', '#ff9d4d', '#4fd6a8', '#f0a3cf', '#f2e04b', '#ffffff'].map(rgb) };

/** tile, tile2, pent, side, pentSide, open, openPent, core */
const skin = (c: string, nums: string[], flag: string, shade: number): Skin => {
  const [tile, tile2, pent, side, pentSide, open, openPent, core] = c.split(' ').map(rgb);
  return { tile, tile2, pent, side, pentSide, open, openPent, core, nums: nums.map(rgb), flag: rgb(flag), shade };
};
const petals = (c: string) => c.split(' ').map(rgb);

export const LOOKS: Look[] = [
  {
    id: 'classic', name: 'Classic Paper', description: 'Sage and gold card, opening into paper flowers', bloom: 'flower',
    petals: petals('#df8768 #a497c0 #eba65d #c5688b #87a0b3 #f2c9a0'),
    blooms: ['classic/flower-1', 'classic/flower-2', 'classic/flower-3'],
    burst: 'classic/torn',
    art: {
      cover: 'classic/card', relief: 'classic/paper-relief', patch: 0.95, depth: 0.34, gloss: 0.02, flat: 0.62,
      light: { hex: '#ffffff', hex2: '#eff7f3', pent: '#f0b45e', side: '#4b756c', pentSide: '#a86a30', open: '#f6f0e4', openPent: '#f8e4c0', core: '#3d5f58', ambient: 0.56, sun: 0.86, line: 0.36 },
      dark: { hex: '#cfdcd8', hex2: '#c0d0cb', pent: '#d2934a', side: '#2c4d46', pentSide: '#7d4d20', open: '#2c3d47', openPent: '#4e4a3a', core: '#0e171c', ambient: 0.4, sun: 0.78, line: 0.6 },
    },
    light: skin('#7eaea3 #8fbaa9 #eba65d #4b756c #a86a30 #f6f0e4 #f8e4c0 #cdbda4', LIGHT_NUMS, '#c9502f', 0.34),
    dark: skin('#5f9488 #6ea295 #d8944c #2c4d46 #7d4d20 #2c3d47 #4e4a3a #15130f', DARK_NUMS, '#d9623f', 0.42),
  },
  {
    id: 'garden', name: 'Garden', description: 'Leaves that open into daisies', bloom: 'daisy',
    petals: petals('#fffaf0 #f4e2a6 #f2a2b4 #fffaf0 #c98ad6 #f0c24f'),
    blooms: ['garden/daisy', 'garden/daisy', 'garden/daisy-2'],
    burst: 'garden/withered',
    art: {
      cover: 'garden/leaf', relief: 'garden/leaf-relief', patch: 0.98, depth: 0.45, gloss: 0.16,
      light: { hex: '#ffffff', hex2: '#ecf5e4', pent: '#e2b047', side: '#3f6321', pentSide: '#93692a', open: '#f1ecdf', openPent: '#f3e3b8', core: '#33501c', ambient: 0.5, sun: 0.86, line: 0.42 },
      dark: { hex: '#e6eee2', hex2: '#d6e2d2', pent: '#cf9c38', side: '#25401a', pentSide: '#6a4a1c', open: '#35463a', openPent: '#4d4a2f', core: '#101d10', ambient: 0.4, sun: 0.8, line: 0.6 },
    },
    light: skin('#7aa25f #8bb06c #e0b54a #4a6b38 #93702a #f1ecdf #f3e3b8 #b9c19a', ['#1f5a2b', '#b9540f', '#63358f', '#a92c50', '#1f5a86', '#33312d'], '#d6553f', 0.34),
    dark: skin('#55793f #63884b #c29a3a #2b4220 #6f5420 #35463a #4d4a2f #10130d', ['#a9dc92', '#f5aa78', '#d3b4f0', '#f7a3b9', '#a0cdee', '#f0e8dc'], '#e2674f', 0.42),
  },
  {
    id: 'candy', name: 'Candy Shop', description: 'Soft pastel sweets and swirls', bloom: 'candy',
    petals: petals('#e2496f #3aa6d0 #f29a2e #7d5cc6 #2fa27a #d94fa6'),
    blooms: ['candy/swirl-1', 'candy/wrapped', 'candy/swirl-2'],
    burst: 'candy/burnt',
    art: {
      cover: 'candy/sugar', relief: 'candy/grains', patch: 0.9, depth: 0.10, gloss: 0.20, plump: 1, sugar: 1,
      light: { hex: '#ffabc0', hex2: '#d3bdf2', hex3: '#a6c8f7', pent: '#729fa8', side: '#cf7f95', pentSide: '#6ea6b0', open: '#fbf4ea', openPent: '#e2eff0', core: '#a9627a', ambient: 0.74, sun: 0.78, line: 0.34 },
      dark: { hex: '#ea93a8', hex2: '#bba6dc', hex3: '#90b0de', pent: '#648e97', side: '#8d4a5e', pentSide: '#3b6d78', open: '#382828', openPent: '#28404a', core: '#1d0f16', ambient: 0.56, sun: 0.76, line: 0.6 },
    },
    light: skin('#f0a3b8 #f4b3c5 #8fd0e6 #b9607c #4a8fa8 #fbf4ea #e2eff0 #e3bfcb', ['#b8325a', '#1f7398', '#6b46b5', '#a85a00', '#1d7a58', '#4a2c38'], '#d6336c', 0.26),
    dark: skin('#b96a83 #c67a92 #5d9db5 #6b3449 #2b5b6c #382828 #28404a #170f13', ['#f7a1b9', '#8fd6f0', '#c9b3f5', '#f5c27d', '#8fdcbb', '#f5e6ec'], '#f0577f', 0.4),
  },
  {
    id: 'cabin', name: 'Woodland Cabin', description: 'Walnut, maple and autumn leaves', bloom: 'leaf',
    petals: petals('#b23a22 #f2b63c #dd5f26 #f0cf6a #9c2f22 #f39a3a'),
    blooms: ['cabin/leaf-1', 'cabin/leaf-2', 'cabin/leaf-3'],
    burst: 'cabin/splintered',
    art: {
      cover: 'cabin/walnut', cover2: 'cabin/maple', relief: 'cabin/grain', patch: 0.8, depth: 0.42, gloss: 0.055, flat: 0.2,
      light: { hex: '#ffffff', hex2: '#ffffff', pent: '#a09a48', side: '#5a3722', pentSide: '#565426', open: '#f8ecd8', openPent: '#eee5bd', core: '#3a2114', ambient: 0.52, sun: 0.9, line: 0.42 },
      dark: { hex: '#fff0e4', hex2: '#e6d2c0', pent: '#98934a', side: '#4a2d1c', pentSide: '#3e461e', open: '#2b1f18', openPent: '#373120', core: '#120a06', ambient: 0.52, sun: 1.02, line: 0.5 },
    },
    light: skin('#c08a5c #cb986a #8fa36a #7d5232 #56683a #f8ecd8 #e9e6c2 #c9a984', ['#5c3626', '#b4452e', '#4f6b2f', '#8a5a00', '#3f6f8a', '#3c2c20'], '#b4452e', 0.34),
    dark: skin('#8f6240 #9c6e4a #6d7f4c #4a2f1b #38451f #3d2c22 #41402a #130f0b', ['#e3b79b', '#f0917a', '#bcd39a', '#ecc574', '#a5cde0', '#f0e4d4'], '#d9623f', 0.42),
  },
  {
    id: 'winter', name: 'Winter Frost', description: 'Blocks of ice and snowflakes', bloom: 'snow',
    petals: petals('#ffffff #d8eef7 #c4dcf0 #ffffff #e6e3f7 #d8eef7'),
    blooms: ['winter/flake-1', 'winter/flake-2', 'winter/flake-3'],
    burst: 'winter/cracked',
    art: {
      cover: 'winter/block', relief: 'winter/ice', patch: 0.9, depth: 0.22, gloss: 0.42, frost: 1,
      light: { hex: '#ffffff', hex2: '#e6f1f8', pent: '#a596d8', side: '#4c7b9c', pentSide: '#6d5fa4', open: '#f6f9fd', openPent: '#ebe5f9', core: '#2f5878', ambient: 0.58, sun: 0.84, line: 0.36 },
      dark: { hex: '#d4e4ee', hex2: '#bfd4e2', pent: '#8d7fc4', side: '#28506d', pentSide: '#463d78', open: '#1d3048', openPent: '#322f58', core: '#081420', ambient: 0.42, sun: 0.8, line: 0.6 },
    },
    light: skin('#8db8cc #9dc5d6 #a9a6d6 #54829a #6a679f #f6f9fd #ebe5f9 #b9d0da', ['#1f62a0', '#8a3f6d', '#3e4d8f', '#2c6a62', '#8a5a1f', '#2a3440'], '#c2456b', 0.3),
    dark: skin('#4f7b92 #5c8aa1 #7672ab #263f4e #3c3a66 #1d3048 #322f58 #0c1115', ['#a5d4ee', '#f0a8cc', '#b9c3f5', '#93d8cc', '#f0c78f', '#e8f1f6'], '#e2638a', 0.42),
  },
  {
    id: 'zen', name: 'Zen Stone', description: 'River stones and lotus flowers', bloom: 'lotus',
    petals: petals('#f3c6cf #fbeee6 #e7a9b8 #f7dcd2 #f3c6cf #fbeee6'),
    blooms: ['zen/lotus-1', 'zen/lotus-3', 'zen/lotus-2'],
    burst: 'zen/broken',
    art: {
      cover: 'zen/pebble', relief: 'zen/grit', patch: 0.8, depth: 0.22, gloss: 0.07, plump: 0.75,
      light: { hex: '#ffffff', hex2: '#f5e9da', hex3: '#d3d8d8', pent: '#8f9f80', side: '#5f605a', pentSide: '#5c6c54', open: '#f7f0e4', openPent: '#e6ead6', core: '#45443f', ambient: 0.6, sun: 0.88, line: 0.36 },
      dark: { hex: '#cfcfca', hex2: '#c8bcae', hex3: '#a6abab', pent: '#778868', side: '#3b3b38', pentSide: '#39452f', open: '#37332e', openPent: '#3a4232', core: '#141210', ambient: 0.46, sun: 0.84, line: 0.6 },
    },
    light: skin('#a3a89f #b0b4aa #6f9488 #6d726a #3f6055 #f7f0e4 #e4ebdd #c4bfb1', ['#2f5d52', '#a0522d', '#5b5780', '#8f3f55', '#3f6f8a', '#33322e'], '#b4562b', 0.32),
    dark: skin('#6b716a #787e76 #4d7568 #363a35 #24403a #37332e #33403a #11110f', ['#9ccbbb', '#eaa985', '#bdb8e0', '#e9a0b2', '#a3cbe0', '#ece7dc'], '#d9744a', 0.42),
  },
  {
    id: 'neon', name: 'Neon', description: 'Dark glass and glowing stars', bloom: 'star',
    petals: petals('#ff3d9a #1fc8e3 #a855f7 #f5b70f #2fd36b #ff7a2f'),
    blooms: ['neon/star-1', 'neon/star-2', 'neon/star-3'],
    burst: 'neon/dead',
    art: {
      cover: 'neon/glass', relief: 'neon/smooth', patch: 0.9, depth: 0.02, gloss: 0.02, plump: 0.45,
      light: { hex: '#463c92', hex2: '#54479f', pent: '#6b2a72', side: '#221c55', pentSide: '#5a1a52', open: '#f1edfc', openPent: '#fbe4f3', core: '#15113a', ambient: 0.56, sun: 0.72, line: 0.34, tube: '#5c84ff', pentTube: '#ff5cb6' },
      dark: { hex: '#352d74', hex2: '#413785', pent: '#54205a', side: '#17123c', pentSide: '#3f123a', open: '#1a1733', openPent: '#321a3a', core: '#07061a', ambient: 0.46, sun: 0.66, line: 0.6, tube: '#567cf5', pentTube: '#f550ac' },
    },
    light: skin('#4a3f8c #564a9c #c43a8a #2a2358 #7a1f56 #f1edfc #fbe4f3 #a79fd0', ['#5b2fc9', '#b81f73', '#006f85', '#8a5200', '#15733a', '#221a44'], '#ff3d9a', 0.3),
    dark: skin('#2f2763 #3a3074 #8f2a68 #191338 #4f1439 #1a1733 #321a3a #07050f', ['#4fe3f7', '#ff7ac0', '#c79bff', '#ffd257', '#6bf09a', '#ffffff'], '#ff3d9a', 0.34),
  },
];

export const lookById = (id: string | null) => LOOKS.find((l) => l.id === id) ?? LOOKS[0];

export const numberColors = (skinOf: Skin, dark: boolean, contrast: boolean) => (contrast ? CONTRAST[dark ? 'dark' : 'light'] : skinOf.nums);

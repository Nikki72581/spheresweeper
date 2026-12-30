import type { Tile, V3 } from './sphere.ts';

/**
 * The sphere's surface in real 3D, drawn by the graphics chip: domed tiles with
 * rounded corners, opened ones sunk below them, all under one light from the top
 * left. sphere-view.ts lays numbers, flags and flowers over the picture it makes.
 * Where WebGL 2 isn't available, `ready` stays false and sphere-view.ts draws the
 * tiles itself, flat.
 */
export interface Material {
  /** Pictures in public/art. `cover` lies on covered tiles, turned a different way on each. */
  cover: string;
  /** A second picture, for hexagons of the second shade. */
  cover2?: string;
  /** Which way the surface of `cover` faces. */
  relief: string;
  /** How much of the picture one tile shows, how deep the relief is, and how shiny covered tiles are. */
  patch: number; depth: number; gloss: number;
  /** 0 for plump tiles, towards 1 for tiles cut flat, like card. */
  flat?: number;
  /** How white with frost the edges of covered tiles are, and how much light passes through them, like ice. */
  frost?: number;
  /** How plump the tiles are, and whether they are sweets: light glows through them and grains of sugar in `cover` show. */
  plump?: number; sugar?: number;
  light: Shades; dark: Shades;
}
export interface Shades {
  /** Multiplies the picture on hexagons, in two shades so the surface isn't flat. */
  hex: string; hex2: string;
  /** A third shade, when the tiles are shared out between three. */
  hex3?: string;
  /** Replaces the picture's color on pentagons. */
  pent: string;
  side: string; pentSide: string;
  open: string; openPent: string;
  /** The ball between the tiles. */
  core: string;
  /** Light around the scene, how strong the main light is, and how dark the lines between opened tiles are. */
  ambient: number; sun: number; line: number;
  /** Colors of a neon tube round the edge of covered hexagons and pentagons, if they have one. */
  tube?: string; pentTube?: string;
}
/** What one tile looks like now. `open` runs from 0, covered, to 1. */
export interface TileState { open: number; glow: number; mark: 0 | 1 | 2 }

type M3 = [V3, V3, V3];
const CORNER = 0.2;       // how far a corner's rounding reaches along each edge, on small tiles
const GAP = 0.05;         // between covered tiles
const OVERLAP = 0.13;     // how much an opened tile grows to close its gaps
const ROUND = 0.15;       // how far the rounded edge reaches in
const rgb = (h: string) => [1, 3, 5].map((i) => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2);
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const unit = (v: V3): V3 => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };

const COMMON = `#version 300 es
precision highp float;
uniform mat3 uTurn;
uniform vec4 uPlace; // center and size on the page, in clip space
uniform float uEye;
vec4 place(vec3 p) {
  float w = uEye - p.z;
  return vec4(p.xy * uPlace.zw + uPlace.xy * w, -p.z * .5 * w, w);
}`;
const VERTEX = `${COMMON}
layout(location = 0) in vec3 aPoint;   // on the unit sphere
layout(location = 1) in vec3 aMiddle;  // of its tile
layout(location = 2) in vec3 aFace;    // the way the covered surface faces
layout(location = 3) in vec3 aOut;     // from the middle of the tile towards this edge
layout(location = 4) in vec4 aUv;      // on the picture; height; how far in from the edge
layout(location = 5) in vec4 aTile;    // its number, the two next to it here, and five sides or six
uniform highp sampler2D uState;
uniform float uPatch, uFlat, uThree;
out vec3 vFace, vOut, vAt;
out vec2 vUv;
out vec4 vInfo;  // open, how far in, a covered tile alongside, height
flat out vec4 vTile; // five sides, second shade, glow, mark
void main() {
  vec4 s = texelFetch(uState, ivec2(int(aTile.x), 0), 0);
  float open = s.r;
  // Opened tiles run into each other, right to the corners; covered ones keep a gap between them.
  vec3 dir = normalize(aMiddle + (aPoint - aMiddle) * (1. + open * ${OVERLAP.toFixed(4)}));
  float height = mix(1. + aUv.z, .945 + aUv.z * .06, open);
  vec3 p = uTurn * (dir * height);
  vAt = p;
  vFace = uTurn * normalize(mix(aFace, aMiddle, max(open * .93, aUv.z < -.031 ? 0. : uFlat)));
  vOut = uTurn * aOut;
  vUv = .5 + aUv.xy * uPatch * .5;
  float beside = 1. - min(texelFetch(uState, ivec2(int(aTile.y), 0), 0).r, texelFetch(uState, ivec2(int(aTile.z), 0), 0).r);
  vInfo = vec4(open, aUv.w, beside, aUv.z);
  float share = fract(aTile.x * .381), shade = share > .62 ? 1. : 0.;
  if (uThree > .5) shade = share < .38 ? 0. : share < .72 ? 1. : 2.;
  vTile = vec4(aTile.w, shade, s.g, s.b);
  gl_Position = place(p);
}`;
const FRAGMENT = `${COMMON}
in vec3 vFace, vOut, vAt;
in vec2 vUv;
in vec4 vInfo;
flat in vec4 vTile;
uniform sampler2D uCover, uCover2, uRelief;
uniform vec3 uHex, uHex2, uHex3, uPent, uSide, uPentSide, uOpen, uOpenPent;
uniform vec4 uLook; // relief, gloss, ambient, sun
uniform float uPulse, uLine, uFlat, uFrost, uPlump, uSugar;
uniform vec3 uTube, uPentTube;
uniform float uFine; // finer lines on big tiles
uniform float uDay;  // 1 in light mode, where opened tiles are pale
out vec4 color;
const vec3 SUN = vec3(-.46, .60, .655);
void main() {
  float open = vInfo.x, in_ = vInfo.y, wall = smoothstep(-.03, -.045, vInfo.w) * (1. - open);
  vec3 N = normalize(vFace), V = normalize(vec3(0., 0., uEye) - vAt);
  vec3 art = mix(texture(uCover, vUv).rgb, texture(uCover2, vUv).rgb, min(vTile.y, 1.) * (1. - vTile.x));
  float level = dot(art, vec3(.3, .59, .11));
  vec3 cover = mix(art * (vTile.y > 1.5 ? uHex3 : mix(uHex, uHex2, vTile.y)), uPent * (.45 + level * 1.9), vTile.x);
  cover = mix(cover, mix(uSide, uPentSide, vTile.x), wall);
  // The relief, laid along the way the picture runs over the tile.
  vec3 bump = texture(uRelief, vUv).rgb * 2. - 1.;
  vec3 px = dFdx(vAt), py = dFdy(vAt); vec2 ux = dFdx(vUv), uy = dFdy(vUv);
  vec3 T = cross(py, N) * ux.x + cross(N, px) * uy.x, B = cross(py, N) * ux.y + cross(N, px) * uy.y;
  float k = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-12));
  vec3 bent = normalize(T * k * bump.x + B * k * bump.y + N * max(bump.z, .2) / uLook.x);
  N = normalize(mix(N, bent, (1. - open) * (1. - wall) * step(.001, k)));
  N = normalize(N + vOut * uPlump * .80 * pow(max(0., 1. - in_), 1.5) * (1. - open) * (1. - wall));
  vec3 base = mix(cover, mix(uOpen, uOpenPent, vTile.x), open);

  float sun = max(0., dot(N, SUN)), sky = .5 + .5 * N.y;
  vec3 light = vec3(1., .985, .95) * sun * uLook.w + vec3(.93, .97, 1.) * uLook.z * (.72 + .28 * sky);
  light = mix(light, light * vec3(1.05, .96, .98), uSugar * (1. - open));
  // Opened tiles are for reading: the light on them is nearly even.
  light = mix(light, vec3(1., .985, .95) * (.86 + .14 * sun / .8) * (uLook.w + uLook.z) * .76, open);
  // Covered tiles darken into the gaps; opened ones lie in the shadow of a covered neighbor.
  float gap = mix(mix(.45, 1., smoothstep(-.05, -.004, vInfo.w)), 1., open);
  float thrown = vInfo.z * (.30 + .70 * smoothstep(-.35, .75, dot(normalize(vOut + 1e-5), normalize(vec3(-.46, .60, .1)))));
  float shade = 1. - open * thrown * .62 * pow(1. - smoothstep(0., .52, in_), 1.35);
  float line = open * (1. - vInfo.z * .4) * (1. - smoothstep(.068 + .010 * uFine, .068 + .020 * uFine + max(fwidth(in_) * 1.3, .016 * uFine), in_));
  // Glancing light round the rim of the ball.
  float turn = clamp(vAt.z / max(length(vAt), .01), 0., 1.);
  vec3 c = base * light * gap * shade * mix(mix(.62, .80, open), 1., smoothstep(.12, .75, turn));
  c *= 1. - line * uLine;
  vec3 H = normalize(SUN + V);
  float shine = pow(max(0., dot(N, H)), 26.) * uLook.y * (1. - open) * (1. - wall);
  c += shine * vec3(1., .98, .9);
  // Card shows a fine pale line where it was cut.
  float cut = smoothstep(.015, .05, in_) * (1. - smoothstep(.06, .06 + max(fwidth(in_) * 1.5, .035 * uFine), in_));
  c *= 1. + uFlat * .42 * cut * (1. - open) * (1. - wall);
  // Ice glows where the light leaves it, across from the sun, and frost gathers on its edges.
  float ice = uFrost * (1. - open);
  float away = smoothstep(-.1, 1., dot(normalize(vOut + 1e-5), normalize(vec3(.46, -.60, .1))));
  c += (ice + uSugar * .9 * (1. - open)) * base * away * .55 * smoothstep(.10, .34, in_) * (1. - smoothstep(.34, .85, in_));
  float rime = 1. - smoothstep(.0, .30 + .35 * (level - .3), in_ + (texture(uRelief, vUv * 1.6).r - .5) * .45);
  c = mix(c, mix(mix(vec3(.46, .72, .92), vec3(.88, .96, 1.), smoothstep(.05, .65, sun)), base * 1.7 + .12, vTile.x * .55) * (uLook.w + uLook.z) * .70 * (.66 + .34 * sun) * mix(.6, 1., smoothstep(.1, .7, turn)), ice * rime * mix(.74, .22, wall));
  // A few grains of sugar on top.
  float grain = smoothstep(.86, .97, level) * uSugar * (1. - open) * smoothstep(.10, .24, in_);
  c = mix(c, vec3(1., .98, .96) * (.35 * uLook.z + .85 * light), grain * .75);
  // A thin glowing tube follows the edge. Its light fills the glass, the gap beside it and any opened tile alongside.
  vec3 tube = mix(uTube, uPentTube, vTile.x);
  float off = abs(in_ - .115), wide = .012 + .010 * uFine;
  float lit = 1. - smoothstep(wide, wide + max(fwidth(in_) * 1.2, .012), off);
  float haze = exp(-off * off / .0045) * .26 + exp(-off * off / .06) * .10;
  c += tube * (1. - open) * mix(haze + lit * .80, .07, wall);
  c += (tube * .5 + dot(tube, vec3(.33)) * .55) * lit * (1. - open) * (1. - wall) * .38;
  c += tube * open * vInfo.z * .15 * pow(1. - smoothstep(0., .50, in_), 2.);
  // Hints, the first tile and the keyboard's tile.
  vec3 warm = vec3(1., .86, .50);
  float edge = 1. - smoothstep(.10, .17, in_);
  // By day they glow honey: brightening a pale tile would only make it look opened.
  vec3 honey = vec3(.96, .56, .10) * (.72 + .42 * sun);
  c = mix(c, mix(c * 1.5 + warm * .30, honey, uDay), vTile.z * mix(.55 + .45 * uPulse, .72 + .28 * uPulse, uDay) * (1. - wall));
  c = mix(c, mix(vec3(1., .93, .66), vec3(1., .80, .34), uDay), vTile.z * edge * .85 * (1. - wall));
  float key = step(.7, vTile.w), inner = smoothstep(.20, .22, in_) * (1. - smoothstep(.27, .29, in_));
  // One line round the numbers a hint reads; two round the keyboard's tile, so color isn't all that tells them apart.
  c = mix(c, mix(vec3(.86, .38, .10), vec3(.66, .20, .02), uDay), step(.3, vTile.w) * (1. - key) * (1. - smoothstep(.11, .18, in_)));
  c = mix(c, mix(vec3(.90, .30, .12), vec3(.55, .07, .02), uDay), key * max(edge, inner));
  color = vec4(pow(c, vec3(1. / 2.2)), 1.);
}`;
const CORE_VERTEX = `${COMMON}
layout(location = 0) in vec3 aPoint;
out vec3 vAt;
void main() { vAt = aPoint; gl_Position = place(aPoint * .925); }`;
const CORE_FRAGMENT = `${COMMON}
in vec3 vAt;
uniform vec3 uCore;
out vec4 color;
void main() { color = vec4(pow(uCore * (.55 + .45 * max(0., dot(normalize(vAt), vec3(-.46, .60, .655)))), vec3(1. / 2.2)), 1.); }`;

/** Every point of every tile, eighteen numbers each (see VERTEX), and the triangles between them. */
export function tileMesh(tiles: Tile[]) {
  const points: number[] = [], faces: number[] = [];
  const steps = tiles.length > 200 ? 2 : 3;
  for (const t of tiles) {
    const sides = t.corners.length, up = t.n;
    // The tile next door across each edge has both of its corners.
    const across = t.corners.map((c, j) => {
      const m = unit(lerp(c, t.corners[(j + 1) % sides], 0.5));
      return t.near.reduce((a, b) => (Math.hypot(...sub(tiles[b].n, m)) < Math.hypot(...sub(tiles[a].n, m)) ? b : a));
    });
    const reach = t.corners.reduce((s, c) => s + Math.hypot(...sub(c, up)), 0) / sides, tall = Math.min(1, reach / 0.24), round = CORNER * Math.min(1, 0.3 / reach);
    const spin = (t.id * 2.39996) % (2 * Math.PI);
    const u = unit(cross(up, Math.abs(up[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), w = cross(up, u);
    const rim: { at: V3; out: V3; by: [number, number] }[] = [];
    t.corners.forEach((c, j) => {
      const before = t.corners[(j + sides - 1) % sides], after = t.corners[(j + 1) % sides], i = (j + sides - 1) % sides;
      const wayOut = (a: V3, b: V3): V3 => unit(cross(sub(b, a), up));
      const flip = (o: V3, at: V3): V3 => (o[0] * (at[0] - up[0]) + o[1] * (at[1] - up[1]) + o[2] * (at[2] - up[2]) < 0 ? [-o[0], -o[1], -o[2]] : o);
      const p = lerp(c, before, round), q = lerp(c, after, round), op = flip(wayOut(before, c), c), oq = flip(wayOut(c, after), c);
      for (let k = 0; k <= steps; k++) {
        const s = k / steps;
        rim.push({ at: lerp(lerp(p, c, s), lerp(c, q, s), s), out: unit(lerp(op, oq, s)), by: k === 0 ? [across[i], across[i]] : k === steps ? [across[j], across[j]] : [across[i], across[j]] });
      }
    });
    // From the foot of the wall, over the rounded edge, to the gently domed middle: [in, height, how much it faces up].
    const rings: [number, number, number][] = [[0, -0.075, 0], [0, -0.03 * tall, 0]];
    for (let k = 1; k <= 5; k++) { const a = (k / 5) * Math.PI / 2; rings.push([ROUND * (1 - Math.cos(a)), -0.03 * tall * (1 - Math.sin(a)), Math.sin(a) ** 0.8]); }
    rings.push([0.42, 0.007 * tall, 0.985], [0.72, 0.011 * tall, 0.995]);
    const first = points.length / 20, n = rim.length;
    const push = (at: V3, out: V3, by: [number, number], inward: number, h: number, facing: number) => {
      const flat = sub(at, up), x = (flat[0] * u[0] + flat[1] * u[1] + flat[2] * u[2]) / reach, y = (flat[0] * w[0] + flat[1] * w[1] + flat[2] * w[2]) / reach;
      const side = Math.sqrt(Math.max(0, 1 - facing * facing)), f = unit([up[0] * facing + out[0] * side, up[1] * facing + out[1] * side, up[2] * facing + out[2] * side]);
      points.push(...unit(at), ...up, ...f, ...out, Math.cos(spin) * x - Math.sin(spin) * y, Math.sin(spin) * x + Math.cos(spin) * y, h, inward, t.id, ...by, sides === 5 ? 1 : 0);
    };
    for (const [inward, h, facing] of rings) for (const r of rim) push(lerp(up, r.at, (1 - GAP) * (1 - inward)), r.out, r.by, inward, h, facing);
    for (let j = 1; j < rings.length; j++) for (let i = 0; i < n; i++) {
      const a = first + (j - 1) * n + i, b = first + (j - 1) * n + (i + 1) % n;
      faces.push(a, b, a + n, b, b + n, a + n);
    }
    const last = first + (rings.length - 1) * n;
    push(up, [0, 0, 0], [t.id, t.id], 1, 0.012 * tall, 1);
    for (let i = 0; i < n; i++) faces.push(last + i, last + (i + 1) % n, last + n);
  }
  return { points: new Float32Array(points), faces: new Uint32Array(faces) };
}

export class Ball {
  readonly canvas = document.createElement('canvas');
  /** Called when a picture has arrived or the graphics chip came back, and the sphere should be drawn again. */
  onChange: () => void = () => {};
  private gl: WebGL2RenderingContext | null = null;
  private tilesOn: Tile[] | null = null;
  private programs: { p: WebGLProgram; at: (name: string) => WebGLUniformLocation | null }[] = [];
  private mesh: { vao: WebGLVertexArrayObject; count: number; buffers: WebGLBuffer[] } | null = null;
  private core: { vao: WebGLVertexArrayObject; count: number } | null = null;
  private state: WebGLTexture | null = null;
  private pictures = new Map<string, { texture: WebGLTexture; loaded: boolean }>();
  private lastKey = '';

  constructor() {
    this.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.gl = null; this.onChange(); });
    this.canvas.addEventListener('webglcontextrestored', () => { this.start(); this.onChange(); });
    this.start();
  }

  private start() {
    this.programs = []; this.mesh = this.core = null; this.tilesOn = null; this.pictures.clear(); this.lastKey = '';
    const gl = this.canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true });
    if (!gl) return;
    try {
      this.programs = [[VERTEX, FRAGMENT], [CORE_VERTEX, CORE_FRAGMENT]].map((sources) => {
        const p = gl.createProgram()!;
        sources.forEach((source, i) => {
          const s = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER)!;
          gl.shaderSource(s, source); gl.compileShader(s);
          if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
          gl.attachShader(p, s);
        });
        gl.linkProgram(p);
        if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'program');
        const known = new Map<string, WebGLUniformLocation | null>();
        return { p, at: (name: string) => { if (!known.has(name)) known.set(name, gl.getUniformLocation(p, name)); return known.get(name)!; } };
      });
    } catch (error) {
      if (!gl.isContextLost()) console.warn('Drawing the sphere without the graphics chip.', error);
      return;
    }
    this.state = gl.createTexture();
    const points: number[] = [], faces: number[] = [], A = 48, B = 24;
    for (let j = 0; j <= B; j++) for (let i = 0; i <= A; i++) { const a = (i / A) * 2 * Math.PI, b = (j / B) * Math.PI; points.push(Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)); }
    for (let j = 0; j < B; j++) for (let i = 0; i < A; i++) { const a = j * (A + 1) + i; faces.push(a, a + 1, a + A + 1, a + 1, a + A + 2, a + A + 1); }
    this.core = this.upload(gl, new Float32Array(points), new Uint32Array(faces), [3]);
    gl.enable(gl.DEPTH_TEST);
    this.gl = gl;
  }

  private upload(gl: WebGL2RenderingContext, points: Float32Array, faces: Uint32Array, sizes: number[]) {
    const vao = gl.createVertexArray()!, buffers = [gl.createBuffer()!, gl.createBuffer()!];
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffers[0]); gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffers[1]); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, faces, gl.STATIC_DRAW);
    const stride = sizes.reduce((a, b) => a + b, 0) * 4;
    let offset = 0;
    sizes.forEach((size, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size, gl.FLOAT, false, stride, offset); offset += size * 4; });
    gl.bindVertexArray(null);
    return { vao, count: faces.length, buffers };
  }

  private picture(gl: WebGL2RenderingContext, name: string, color: boolean) {
    let entry = this.pictures.get(name);
    if (!entry) {
      const made: { texture: WebGLTexture; loaded: boolean } = { texture: gl.createTexture()!, loaded: false };
      entry = made;
      this.pictures.set(name, made);
      const image = new Image();
      image.onload = () => {
        if (this.gl !== gl) return;
        gl.bindTexture(gl.TEXTURE_2D, made.texture);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
        gl.texImage2D(gl.TEXTURE_2D, 0, color ? gl.SRGB8_ALPHA8 : gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, image);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        const sharp = gl.getExtension('EXT_texture_filter_anisotropic');
        if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 4);
        made.loaded = true; this.lastKey = '';
        this.onChange();
      };
      image.src = `${import.meta.env.BASE_URL}art/${name}.webp`;
    }
    return entry;
  }

  /** Can this material be drawn yet? Asking for it starts loading its pictures. */
  ready(m: Material) {
    const { gl } = this;
    if (!gl || gl.isContextLost()) return false;
    return [this.picture(gl, m.cover, true), this.picture(gl, m.cover2 ?? m.cover, true), this.picture(gl, m.relief, false)].every((p) => p.loaded);
  }

  /** Draw the sphere at `place`: its center and focal length, in pixels of a `width` by `height` picture. */
  draw(tiles: Tile[], states: TileState[], turn: M3, m: Material, dark: boolean, pulse: number, eye: number, place: { x: number; y: number; focal: number }, width: number, height: number) {
    const gl = this.gl!, bytes = new Uint8Array(tiles.length * 4);
    states.forEach((s, i) => bytes.set([s.open * 255, s.glow * 255, s.mark * 127, 255], i * 4));
    const key = [turn, place.x, place.y, place.focal, width, height, dark, m.cover, states.some((s) => s.glow) ? pulse : 0, bytes].join();
    if (key === this.lastKey && tiles === this.tilesOn) return;
    this.lastKey = key;
    if (this.canvas.width !== width || this.canvas.height !== height) { this.canvas.width = width; this.canvas.height = height; }
    if (tiles !== this.tilesOn) {
      if (this.mesh) { gl.deleteVertexArray(this.mesh.vao); this.mesh.buffers.forEach((b) => gl.deleteBuffer(b)); }
      const { points, faces } = tileMesh(tiles);
      this.mesh = this.upload(gl, points, faces, [3, 3, 3, 3, 4, 4]);
      this.tilesOn = tiles;
    }
    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.state);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, tiles.length, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
    for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST);
    for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.picture(gl, m.cover, true).texture);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.picture(gl, m.relief, false).texture);

    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, this.picture(gl, m.cover2 ?? m.cover, true).texture);

    const shades = dark ? m.dark : m.light;
    [this.core!, this.mesh!].forEach((mesh, i) => {
      const { p, at } = this.programs[i ? 0 : 1];
      gl.useProgram(p);
      gl.uniformMatrix3fv(at('uTurn'), false, [0, 1, 2].flatMap((c) => turn.map((r) => r[c])));
      gl.uniform4f(at('uPlace'), (place.x / width) * 2 - 1, 1 - (place.y / height) * 2, (place.focal / width) * 2, (place.focal / height) * 2);
      gl.uniform1f(at('uEye'), eye);
      if (!i) gl.uniform3fv(at('uCore'), rgb(shades.core));
      else {
        gl.uniform1i(at('uCover'), 0); gl.uniform1i(at('uRelief'), 1); gl.uniform1i(at('uState'), 2); gl.uniform1i(at('uCover2'), 3);
        gl.uniform1f(at('uPatch'), m.patch); gl.uniform1f(at('uFlat'), m.flat ?? 0); gl.uniform1f(at('uThree'), shades.hex3 ? 1 : 0); gl.uniform1f(at('uFrost'), m.frost ?? 0); gl.uniform1f(at('uPlump'), m.plump ?? 0); gl.uniform1f(at('uSugar'), m.sugar ?? 0); gl.uniform1f(at('uPulse'), pulse); gl.uniform1f(at('uDay'), dark ? 0 : 1); gl.uniform1f(at('uLine'), shades.line); gl.uniform1f(at('uFine'), Math.min(1, Math.sqrt(tiles.length / 162)));
        gl.uniform4f(at('uLook'), m.depth, m.gloss, shades.ambient, shades.sun);
        for (const [name, c] of [['uHex', shades.hex], ['uHex2', shades.hex2], ['uHex3', shades.hex3 ?? shades.hex2], ['uPent', shades.pent], ['uSide', shades.side], ['uPentSide', shades.pentSide], ['uOpen', shades.open], ['uOpenPent', shades.openPent], ['uTube', shades.tube ?? '#000000'], ['uPentTube', shades.pentTube ?? '#000000']]) gl.uniform3fv(at(name), rgb(c));
      }
      gl.bindVertexArray(mesh.vao);
      gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_INT, 0);
    });
    gl.bindVertexArray(null);
  }
}

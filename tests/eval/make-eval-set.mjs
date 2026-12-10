// Evaluation test set generator (owner: Alex). Plain Node (zlib), no npm deps, deterministic (seeded PRNG per image).
// Run from the repo root:  node tests/eval/make-eval-set.mjs
// Writes: public/eval/images/NN-slug.png (26 images) and public/eval/truth.json. Rules: docs/evaluation.md.
//
// How an image is made (so the score means something):
//   1. A "scene" is a stack of shapes painted with BASE paint colors (the truth). Each pixel is 3x3 supersampled (soft, anti-aliased edges)
//      and the edges are slightly wavy (hand-cut look).
//   2. Photo effects on top: vignette, a lighting gradient, cast shadows, highlights, low-frequency texture, weave or wood grain,
//      a small Gaussian blur and per-pixel noise.
//   3. Truth is read from the hard class map (which paint each pixel really is), never from the final pixels:
//      colors[].share = exact pixel share of that paint; target.areas = number of drawn blobs, checked against 8-connected components of
//      the class map that meet the engine limits (>= 0.6 % of the image, survives two 3x3 erosions).
import fs from 'node:fs';
import zlib from 'node:zlib';
import crypto from 'node:crypto';

const ROOT = new URL('../../', import.meta.url);
const OUT_DIR = new URL('public/eval/', ROOT);
const IMG_DIR = new URL('images/', OUT_DIR);
const K = 6;                    // fixed k for every image = the app default (js/app/config.js DEFAULT_SETTINGS.k)
const MIN_LIST_SHARE = 0.005;   // paints under 0.5 % of the pixels are not listed as truth colors (the engine drops that little too)
const MIN_BLOB_SHARE = 0.006;   // a counted blob must be at least this share of the image (limit is 0.5 %, margin for open and soft edges)
const MIN_BLOB_ERODE = 2;       // ... and must survive this many 3x3 erosions (wider than 2 px after the 200 px downscale)

// ---------- PRNG, PNG writer ----------
function mulberry32(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const gauss = (rnd) => { const u = 1 - rnd(), v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
function crc32(buf) { let c, crc = ~0; for (let i = 0; i < buf.length; i++) { c = (crc ^ buf[i]) & 0xff; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crc = (crc >>> 8) ^ c; } return ~crc >>> 0; }
function chunk(type, data) { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td)); return Buffer.concat([len, td, crc]); }
function png(rgb, W, H) { // same writer as tests/fixtures/make-region-fixtures.mjs, with W and H as arguments
  const raw = Buffer.alloc((W * 3 + 1) * H);
  for (let y = 0; y < H; y++) { raw[y * (W * 3 + 1)] = 0; rgb.copy(raw, y * (W * 3 + 1) + 1, y * W * 3, (y + 1) * W * 3); }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

// ---------- color math (D65 sRGB -> Lab, CIEDE2000 after Sharma et al. 2005) ----------
function rgb2lab([r, g, b]) {
  const f = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  const R = f(r), G = f(g), B = f(b);
  const X = (0.4124564 * R + 0.3575761 * G + 0.1804375 * B) / 0.95047, Y = 0.2126729 * R + 0.7151522 * G + 0.072175 * B, Z = (0.0193339 * R + 0.119192 * G + 0.9503041 * B) / 1.08883;
  const t = (v) => (v > 216 / 24389 ? Math.cbrt(v) : (24389 / 27 * v + 16) / 116);
  return [116 * t(Y) - 16, 500 * (t(X) - t(Y)), 200 * (t(Y) - t(Z))];
}
function de2000([L1, a1, b1], [L2, a2, b2]) {
  const rad = (d) => d * Math.PI / 180, hue = (b, a) => { const t = Math.atan2(b, a) * 180 / Math.PI; return t < 0 ? t + 360 : t; };
  const C1 = Math.hypot(a1, b1), C2 = Math.hypot(a2, b2), Cb = (C1 + C2) / 2;
  const G = 0.5 * (1 - Math.sqrt(Cb ** 7 / (Cb ** 7 + 25 ** 7)));
  const a1p = (1 + G) * a1, a2p = (1 + G) * a2, C1p = Math.hypot(a1p, b1), C2p = Math.hypot(a2p, b2);
  const h1p = C1p === 0 ? 0 : hue(b1, a1p), h2p = C2p === 0 ? 0 : hue(b2, a2p);
  const dLp = L2 - L1, dCp = C2p - C1p;
  let dhp = 0; if (C1p * C2p !== 0) { dhp = h2p - h1p; if (dhp > 180) dhp -= 360; else if (dhp < -180) dhp += 360; }
  const dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin(rad(dhp) / 2);
  const Lb = (L1 + L2) / 2, Cbp = (C1p + C2p) / 2;
  let hb = h1p + h2p; if (C1p * C2p !== 0) { hb = (h1p + h2p) / 2; if (Math.abs(h1p - h2p) > 180) hb += h1p + h2p < 360 ? 180 : -180; }
  const T = 1 - 0.17 * Math.cos(rad(hb - 30)) + 0.24 * Math.cos(rad(2 * hb)) + 0.32 * Math.cos(rad(3 * hb + 6)) - 0.2 * Math.cos(rad(4 * hb - 63));
  const dTh = 30 * Math.exp(-(((hb - 275) / 25) ** 2)), Rc = 2 * Math.sqrt(Cbp ** 7 / (Cbp ** 7 + 25 ** 7));
  const Sl = 1 + 0.015 * (Lb - 50) ** 2 / Math.sqrt(20 + (Lb - 50) ** 2), Sc = 1 + 0.045 * Cbp, Sh = 1 + 0.015 * Cbp * T, Rt = -Math.sin(rad(2 * dTh)) * Rc;
  return Math.sqrt((dLp / Sl) ** 2 + (dCp / Sc) ** 2 + (dHp / Sh) ** 2 + Rt * (dCp / Sc) * (dHp / Sh));
}
// Sharma et al. test pair 1: (50, 2.6772, -79.7751) vs (50, 0, -82.7485) = 2.0425
if (Math.abs(de2000([50, 2.6772, -79.7751], [50, 0, -82.7485]) - 2.0425) > 1e-3) throw new Error('de2000 self-check failed');

// ---------- shape helpers (pixel units; later shapes are painted on top) ----------
const S = (c, inside, blob = true, bb = null) => ({ c, inside, blob, bb });
const R = (c, x0, y0, x1, y1, blob = true) => S(c, (x, y) => x >= x0 && x < x1 && y >= y0 && y < y1, blob, [x0, y0, x1, y1]);
const C = (c, cx, cy, r, blob = true) => S(c, (x, y) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r, blob, [cx - r, cy - r, cx + r, cy + r]);
const E = (c, cx, cy, rx, ry, ang = 0, blob = true) => {
  const ca = Math.cos(ang), sa = Math.sin(ang), m = Math.max(rx, ry);
  return S(c, (x, y) => { const dx = x - cx, dy = y - cy, u = dx * ca + dy * sa, v = -dx * sa + dy * ca; return (u / rx) ** 2 + (v / ry) ** 2 <= 1; }, blob, [cx - m, cy - m, cx + m, cy + m]);
};
const P = (c, pts, blob = true) => {
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  return S(c, (x, y) => { let ins = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) ins = !ins; } return ins; }, blob, [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]);
};
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const pick = (rnd, n) => Math.floor(rnd() * n);

// ---------- scenes ----------
// pal: key -> [name, [r,g,b]]. Order of keys is the paint index. `target` is a palette key. `shapes` bottom to top, `bg` is the fill below them.
// light: vig (corner darkening), grad [angleRad, amount], shadows[], lights[], tex (blotchy), weave, grain, noise (sigma, levels), blur (sigma, px), warp (px).
const SCENES = [
  { id: '01-ticking-stripes', title: 'Navy and mustard striped fabric', W: 360, H: 270, target: 'navy', build() {
    const shapes = [];
    for (let p = 0; p < 3; p++) { const x0 = 10 + p * 120; shapes.push(R('navy', x0, 0, x0 + 40, 270), R('mustard', x0 + 70, 0, x0 + 90, 270)); }
    return { pal: { cream: ['cream', [239, 230, 210]], navy: ['navy blue', [39, 64, 107]], mustard: ['mustard', [217, 163, 43]] }, bg: 'cream', shapes,
      light: { vig: 0.3, grad: [0.4, 0.18], shadows: [{ nx: 0.7, ny: 0.7, d: 250, w: 4, soft: 40, depth: 0.12 }], tex: 0.03, weave: 0.035, noise: 3.2, blur: 0.8, warp: 1.5 },
      notes: 'Three wide navy stripes between cream and mustard, soft fold shadow and vignette. An easy fabric with clear edges.' };
  } },
  { id: '02-polka-dots', title: 'Teal fabric with white and coral dots', W: 360, H: 270, target: 'white', build() {
    const shapes = [];
    for (let j = 0; j < 3; j++) for (let i = 0; i < 4; i++) shapes.push(C((i + j) % 2 ? 'coral' : 'white', 45 + 90 * i, 45 + 90 * j, 22));
    return { pal: { teal: ['teal', [30, 130, 130]], white: ['white', [245, 245, 240]], coral: ['coral', [236, 106, 92]] }, bg: 'teal', shapes,
      light: { vig: 0.35, grad: [-0.8, 0.15], lights: [{ x: 90, y: 60, r: 70, amt: 0.22 }], tex: 0.03, weave: 0.03, noise: 3.5, blur: 0.9, warp: 1.2 },
      notes: 'Six white and six coral dots (r 22 px) on teal, a soft highlight in the top left. Dots are well above the size limit.' };
  } },
  { id: '03-gingham', title: 'Red gingham check', W: 360, H: 270, target: 'red', build() {
    const shapes = [];
    for (let i = 0; i < 8; i += 2) shapes.push(R('pink', i * 45, 0, i * 45 + 45, 270, false));
    for (let j = 0; j < 6; j += 2) shapes.push(R('pink', 0, j * 45, 360, j * 45 + 45, false));
    for (let j = 0; j < 6; j += 2) for (let i = 0; i < 8; i += 2) shapes.push(R('red', i * 45, j * 45, i * 45 + 45, j * 45 + 45));
    return { pal: { white: ['white', [244, 242, 238]], pink: ['light red', [232, 150, 156]], red: ['red', [190, 38, 45]] }, bg: 'white', shapes,
      light: { vig: 0.25, grad: [0.9, 0.2], tex: 0.03, weave: 0.05, noise: 3, blur: 0.8, warp: 1.8 },
      notes: 'Three tones from one gingham weave: white, light red where one thread shows, red where both cross. Twelve separate red squares. Light red against white is a modest difference.' };
  } },
  { id: '04-nine-patch-quilt', title: 'Nine-patch quilt block', W: 360, H: 360, target: 'rust', build() {
    const shapes = [];
    for (const [i, j] of [[0, 0], [2, 0], [0, 2], [2, 2]]) { shapes.push(R('rust', i * 120, j * 120, i * 120 + 120, j * 120 + 120), C('sage', i * 120 + 60, j * 120 + 60, 28, false)); }
    for (const [i, j] of [[1, 0], [0, 1], [2, 1], [1, 2]]) shapes.push(R('cream', i * 120, j * 120, i * 120 + 120, j * 120 + 120, false));
    shapes.push(R('teal', 120, 120, 240, 240, false), R('mustard', 150, 150, 210, 210, false));
    return { pal: { rust: ['rust', [178, 84, 40]], cream: ['cream', [236, 228, 206]], teal: ['teal', [34, 112, 120]], mustard: ['mustard', [216, 164, 44]], sage: ['sage green', [140, 165, 125]] }, bg: 'cream', shapes,
      light: { vig: 0.3, grad: [0.5, 0.2], shadows: [{ nx: 0.6, ny: 0.8, d: 330, w: 6, soft: 50, depth: 0.15 }], tex: 0.03, weave: 0.035, noise: 3.2, blur: 0.9, warp: 1.8 },
      notes: 'Five fabrics in a nine-patch. Four rust corner patches, each with a sage circle in it. Seams are not drawn; the weave and a soft shadow add texture.' };
  } },
  { id: '05-half-square-triangles', title: 'Quilt of rust and indigo triangles', W: 360, H: 270, target: 'rust', build() {
    const shapes = []; const g = 8;
    for (let j = 0; j < 3; j++) for (let i = 0; i < 4; i++) {
      const x0 = i * 90, y0 = j * 90, x1 = x0 + 90, y1 = y0 + 90, col = (i + j) % 2 === 0 ? 'rust' : 'indigo';
      shapes.push(P(col, (i % 2 === 0) ? [[x0 + g, y0 + g + 4], [x0 + g, y1 - g], [x1 - g - 4, y1 - g]] : [[x1 - g, y0 + g], [x0 + g + 4, y0 + g], [x1 - g, y1 - g - 4]]));
    }
    return { pal: { cream: ['cream', [240, 232, 214]], rust: ['rust', [178, 84, 40]], indigo: ['indigo', [52, 60, 140]] }, bg: 'cream', shapes,
      light: { vig: 0.3, grad: [-0.6, 0.18], tex: 0.03, weave: 0.04, noise: 3.2, blur: 0.9, warp: 1.6 },
      notes: 'Six rust and six indigo triangles, each set in a cream square, so none touch. Rust and indigo are far apart in hue.' };
  } },
  { id: '06-brick-patchwork', title: 'Brick patchwork of five fabrics', W: 360, H: 270, target: null, build(rnd) {
    const keys = ['plum', 'sage', 'cream', 'rust', 'indigo'], shapes = [], bricks = [], rows = 5, rh = 54;
    let prev = [];
    for (let r = 0; r < rows; r++) {
      const cur = []; let x = 0;
      while (x < 360) {
        let w = 60 + pick(rnd, 6) * 14; if (360 - (x + w) < 60) w = 360 - x;
        let c, tries = 0; do { c = keys[pick(rnd, keys.length)]; tries++; } while (tries < 60 && ((cur.length && cur[cur.length - 1].c === c) || prev.some((b) => b.c === c && b.x0 < x + w + 6 && b.x1 > x - 6)));
        cur.push({ c, x0: x, x1: x + w }); x += w;
      }
      cur.forEach((b) => bricks.push({ ...b, y0: r * rh })); prev = cur;
    }
    // 5 px of base cloth between bricks is not drawn; bricks are inset so neighbours never touch
    bricks.forEach((b) => shapes.push(R(b.c, b.x0 + 3, b.y0 + 3, b.x1 - 3, b.y0 + rh - 3)));
    const counts = {}; bricks.forEach((b) => { counts[b.c] = (counts[b.c] || 0) + 1; });
    const tk = keys.filter((k) => counts[k] >= 2 && counts[k] <= 12).sort((a, b) => counts[b] - counts[a])[0];
    return { pal: { plum: ['plum', [110, 50, 92]], sage: ['sage green', [140, 165, 125]], cream: ['cream', [238, 230, 210]], rust: ['rust', [178, 84, 40]], indigo: ['indigo', [52, 60, 140]], gap: ['seam gap', [205, 196, 178]] }, bg: 'gap', shapes, target: tk,
      light: { vig: 0.3, grad: [0.3, 0.2], tex: 0.03, weave: 0.04, noise: 3.2, blur: 0.9, warp: 1.5 },
      notes: `Randomly laid bricks (seeded) in five fabrics with a thin seam gap. Target is the fabric with the most bricks (${counts[tk]}). Neighbours never share a fabric. The seam gap is a sixth paint (about 17 percent of the pixels, close to cream), so all six slots of k=6 are needed.` };
  } },
  { id: '07-red-mug-on-wood', title: 'Red mug on a wooden table', W: 360, H: 270, target: 'red', build() {
    const shapes = [E('saucer', 180, 205, 100, 30, 0, false), R('red', 130, 90, 230, 205), E('red', 180, 205, 50, 14), E('red', 180, 90, 50, 14),
      S('red', (x, y) => x >= 224 && ((x - 238) / 30) ** 2 + ((y - 148) / 38) ** 2 <= 1 && ((x - 238) / 17) ** 2 + ((y - 148) / 24) ** 2 > 1, true, [224, 108, 270, 188]),
      E('coffee', 180, 92, 42, 10, 0, false)];
    return { pal: { wood: ['wood brown', [138, 90, 51]], saucer: ['off-white saucer', [236, 232, 222]], red: ['mug red', [196, 50, 40]], coffee: ['coffee', [70, 40, 25]] }, bg: 'wood', shapes, areas: 1,
      light: { vig: 0.4, grad: [0.6, 0.25], grain: 0.07, tex: 0.04, noise: 3, blur: 0.9, warp: 0.6,
        shadows: [{ kind: 'ellipse', cx: 205, cy: 222, rx: 120, ry: 22, soft: 0.5, depth: 0.45 }], lights: [{ x: 150, y: 120, r: 6, amt: 0.6 }] },
      shade: (x, y, c) => { if (c !== 'red') return 1; const u = Math.max(0, Math.min(1, (x - 130) / 100)); return x < 232 ? 0.55 + 0.65 * Math.sin(Math.PI * (0.12 + 0.76 * (1 - u))) : 0.9; },
      notes: 'One red mug (body, rim, handle are one area) on a saucer on wood with strong grain. The mug is shaded like a cylinder, so its red runs from dark to bright with a small highlight.' };
  } },
  { id: '08-lemons-in-bowl', title: 'Three lemons above a blue bowl', W: 360, H: 270, target: 'yellow', build() {
    const shapes = [E('yellow', 100, 130, 36, 26, -0.3), E('yellow', 180, 122, 36, 26, 0.15), E('yellow', 260, 130, 36, 26, 0.35),
      E('green', 60, 95, 22, 9, -0.6), E('green', 310, 98, 22, 9, 0.6),
      S('bowl', (x, y) => y >= 150 && ((x - 180) / 140) ** 2 + ((y - 150) / 90) ** 2 <= 1, false, [40, 150, 320, 240])];
    return { pal: { cloth: ['pale linen', [232, 228, 218]], bowl: ['blue-gray bowl', [88, 118, 150]], yellow: ['lemon yellow', [236, 200, 40]], green: ['leaf green', [70, 130, 60]] }, bg: 'cloth', shapes,
      light: { vig: 0.35, grad: [-0.5, 0.2], tex: 0.03, weave: 0.02, noise: 3.2, blur: 1.0, warp: 0.5,
        shadows: [{ kind: 'ellipse', cx: 180, cy: 250, rx: 160, ry: 25, soft: 0.5, depth: 0.3 }], lights: [{ x: 130, y: 205, r: 25, amt: 0.25 }] },
      shade: (x, y, c) => (c === 'bowl' ? 0.7 + 0.35 * (1 - Math.abs(x - 140) / 180) : c === 'yellow' ? 0.85 + 0.2 * Math.sin((y - 100) / 60) : 1),
      notes: 'Three separate lemons, the bowl hides their lower edge. Yellow against pale linen is a clear difference, the leaves are small (under 1 percent each).' };
  } },
  { id: '09-apples-on-green-cloth', title: 'Four red apples and one green apple', W: 360, H: 270, target: 'red', build() {
    const shapes = [C('red', 75, 80, 36), C('red', 190, 65, 36), C('red', 290, 95, 36), C('red', 250, 200, 36), C('lime', 110, 200, 36, false)];
    [[75, 80], [190, 65], [290, 95], [250, 200], [110, 200]].forEach(([x, y]) => shapes.push(R('stem', x - 2, y - 46, x + 2, y - 34, false)));
    return { pal: { cloth: ['green cloth', [76, 120, 70]], red: ['apple red', [186, 36, 40]], lime: ['light green apple', [160, 190, 80]], stem: ['stem brown', [70, 45, 30]] }, bg: 'cloth', shapes,
      light: { vig: 0.4, grad: [0.9, 0.2], tex: 0.045, weave: 0.03, noise: 3.5, blur: 1.0, warp: 0.5,
        lights: [{ x: 60, y: 62, r: 6, amt: 0.5 }, { x: 175, y: 47, r: 6, amt: 0.5 }, { x: 275, y: 77, r: 6, amt: 0.5 }, { x: 235, y: 182, r: 6, amt: 0.5 }] },
      shade: (x, y, c) => (c === 'red' || c === 'lime' ? 0.85 + 0.15 * Math.cos(y * 0.07 + x * 0.03) : 1),
      notes: 'Four red apples and one light green apple on a green cloth: the green apple is close to the cloth in hue. Stems are tiny and below the listing limit.' };
  } },
  { id: '10-buttons-on-linen', title: 'Coral and teal buttons on linen', W: 360, H: 270, target: 'coral', build() {
    const shapes = [], teal = new Set([1, 4, 6]);
    for (let n = 0; n < 8; n++) { const x = 60 + 80 * (n % 4), y = 85 + 105 * Math.floor(n / 4); shapes.push(C(teal.has(n) ? 'teal' : 'coral', x, y, 26)); for (const [dx, dy] of [[-7, -7], [7, -7], [-7, 7], [7, 7]]) shapes.push(C('hole', x + dx, y + dy, 3, false)); }
    return { pal: { linen: ['linen beige', [214, 196, 166]], coral: ['coral', [226, 96, 84]], teal: ['teal', [34, 128, 138]], hole: ['button holes', [40, 35, 35]] }, bg: 'linen', shapes,
      light: { vig: 0.3, grad: [-0.3, 0.2], tex: 0.04, weave: 0.07, noise: 3.2, blur: 0.9, warp: 0.4, shadows: [{ kind: 'ellipse', cx: 220, cy: 150, rx: 190, ry: 20, soft: 0.8, depth: 0.12 }] },
      notes: 'Five coral and three teal buttons on strongly woven linen. Each button has four tiny dark holes (about 28 px each) that no engine setting can keep as areas.' };
  } },
  { id: '11-coast-bands', title: 'Coast with sky, hills, sea and sand', W: 360, H: 270, target: 'sand', build() {
    const hillTop = (x) => 100 + 12 * Math.sin(x / 40), shore = (x) => 180 + 8 * Math.sin(x / 25 + 1);
    const shapes = [E('cloud', 80, 45, 55, 16), E('cloud', 260, 62, 45, 13),
      S('hills', (x, y) => y > hillTop(x) && y < hillTop(x) + 24, false), S('sea', (x, y) => y >= hillTop(x) + 24 && y < shore(x), false), S('sand', (x, y) => y >= shore(x))];
    return { pal: { sky: ['sky blue', [120, 170, 215]], cloud: ['cloud white', [244, 244, 242]], hills: ['hill green', [70, 110, 70]], sea: ['sea blue-green', [30, 100, 140]], sand: ['sand', [226, 205, 160]] }, bg: 'sky', shapes,
      light: { vig: 0.3, grad: [Math.PI / 2, 0.45], tex: 0.025, noise: 3, blur: 1.1, warp: 0, shadows: [] },
      notes: 'Horizontal bands with a strong sky gradient from deep to pale. The sea and sky are both blue, with a lighter horizon band. Target is the one sand area.' };
  } },
  { id: '12-sunset-mountains', title: 'Sunset over two mountain ridges', W: 400, H: 300, target: 'sun', build() {
    const far = (x) => 160 - 25 * Math.abs(Math.sin(x / 55 + 0.5)), near = (x) => 215 - 30 * Math.abs(Math.sin(x / 38 + 2));
    const shapes = [C('sun', 250, 115, 30), S('far', (x, y) => y > far(x), false), S('near', (x, y) => y > near(x), false)];
    return { pal: { sky: ['sunset orange', [240, 140, 70]], sun: ['sun yellow', [250, 215, 100]], far: ['far ridge purple', [120, 80, 130]], near: ['near ridge dark', [50, 35, 70]] }, bg: 'sky', shapes,
      light: { vig: 0.35, grad: [Math.PI / 2, 0.35], tex: 0.02, noise: 3.5, blur: 1.2, warp: 0, lights: [{ x: 250, y: 115, r: 70, amt: 0.2 }] },
      notes: 'Orange sky that brightens toward the horizon, a pale sun partly behind the far ridge, a purple ridge and a very dark ridge. A glow around the sun lightens the sky and the sun.' };
  } },
  { id: '13-trees-and-meadow', title: 'Four fir trees on a meadow', W: 360, H: 270, target: 'tree', build() {
    const shapes = [R('meadow', 0, 150, 360, 270, false)];
    [60, 150, 240, 320].forEach((cx) => { shapes.push(R('trunk', cx - 5, 190, cx + 5, 216, false), P('tree', [[cx, 80], [cx - 35, 192], [cx + 35, 192]])); });
    return { pal: { sky: ['sky blue', [140, 190, 230]], meadow: ['meadow green', [110, 160, 70]], tree: ['fir green', [30, 85, 50]], trunk: ['trunk brown', [90, 60, 40]] }, bg: 'sky', shapes,
      light: { vig: 0.35, grad: [Math.PI / 2, 0.25], tex: 0.045, noise: 3.5, blur: 1.1, warp: 0.5, shadows: [{ kind: 'ellipse', cx: 190, cy: 235, rx: 220, ry: 35, soft: 0.6, depth: 0.12 }] },
      notes: 'Four dark triangular firs against sky and meadow. Trunks are narrow (each under 0.5 percent of the image).' };
  } },
  { id: '14-autumn-leaves', title: 'Orange, red and yellow leaves on soil', W: 360, H: 270, target: 'orange', build(rnd) {
    const order = ['orange', 'red', 'yellow', 'orange', 'yellow', 'red', 'orange', 'red', 'orange', 'yellow', 'red', 'orange'], shapes = [];
    order.forEach((c, n) => { const x = 50 + 85 * (n % 4) + (rnd() - 0.5) * 14, y = 45 + 90 * Math.floor(n / 4) + (rnd() - 0.5) * 14; shapes.push(E(c, x, y, 34, 17, rnd() * Math.PI)); });
    return { pal: { soil: ['soil brown', [96, 70, 48]], orange: ['orange leaf', [224, 120, 36]], red: ['red leaf', [176, 40, 36]], yellow: ['yellow leaf', [230, 190, 50]] }, bg: 'soil', shapes,
      light: { vig: 0.4, grad: [0.7, 0.25], tex: 0.07, noise: 4, blur: 1.0, warp: 0.4, shadows: [{ nx: 0.5, ny: 0.86, d: 140, w: 15, soft: 40, depth: 0.25 }] },
      notes: 'Twelve leaves in three warm colors on mottled soil: orange sits between red and yellow. A blotchy shadow band crosses the picture.' };
  } },
  { id: '15-daisies', title: 'Three daisies in grass', W: 360, H: 270, target: 'yellow', build() {
    const shapes = [];
    [[90, 100], [250, 90], [180, 200]].forEach(([cx, cy]) => {
      shapes.push(C('white', cx, cy, 30));
      for (let p = 0; p < 8; p++) { const a = p * Math.PI / 4 + 0.2; shapes.push(E('white', cx + 30 * Math.cos(a), cy + 30 * Math.sin(a), 26, 9, a, false)); }
      shapes.push(C('yellow', cx, cy, 16));
    });
    return { pal: { grass: ['grass green', [70, 140, 60]], white: ['petal white', [245, 245, 240]], yellow: ['center yellow', [240, 190, 30]] }, bg: 'grass', shapes,
      light: { vig: 0.4, grad: [-0.4, 0.2], tex: 0.08, noise: 4.2, blur: 1.0, warp: 0.5, lights: [{ x: 80, y: 80, r: 90, amt: 0.15 }] },
      notes: 'Three flowers: white petals around a yellow center, on coarse grass texture. The petal ring is one white area per flower.' };
  } },
  { id: '16-shadow-across-stripes', title: 'Blue cloth with red stripes, diagonal shadow', W: 360, H: 270, target: 'red', build() {
    const shapes = [R('red', 80, 0, 120, 270), R('red', 240, 0, 280, 270), R('cream', 150, 0, 170, 270, false), R('cream', 310, 0, 330, 270, false)];
    return { pal: { blue: ['cobalt blue', [30, 70, 160]], red: ['red', [200, 40, 50]], cream: ['cream', [240, 230, 200]] }, bg: 'blue', shapes,
      light: { vig: 0.25, grad: [0.4, 0.12], tex: 0.03, weave: 0.04, noise: 3.2, blur: 0.9, warp: 1.2, shadows: [{ nx: 0.8, ny: 0.6, d: 175, w: 45, soft: 18, depth: 0.58 }] },
      notes: 'Hard case: a strong diagonal shadow (it cuts the light to about 40 percent) crosses blue, red and cream. The shadowed blue is darker than the lit blue by a large step. Truth lists the unshadowed paints only.' };
  } },
  { id: '17-two-close-beiges', title: 'Two nearly matching beige fabrics', W: 360, H: 270, target: 'ecru', build() {
    const shapes = [C('ecru', 70, 70, 34), C('ecru', 290, 70, 34), C('ecru', 70, 200, 34), C('ecru', 290, 200, 34), P('navy', [[180, 80], [220, 135], [180, 190], [140, 135]], false)];
    return { pal: { cream: ['cream beige', [232, 222, 196]], ecru: ['ecru beige', [218, 205, 176]], navy: ['navy', [40, 50, 80]] }, bg: 'cream', shapes,
      light: { vig: 0.2, grad: [0.5, 0.1], tex: 0.02, weave: 0.03, noise: 2.5, blur: 0.8, warp: 1.0 },
      notes: 'Hard case: cream and ecru beige differ by a small step (see the ΔE2000 for the closest pair at the end), with only mild lighting. Four ecru circles and a navy diamond.' };
  } },
  { id: '18-thin-lines-and-squares', title: 'Paper grid with thin red lines and two squares', W: 360, H: 270, target: 'blue', build() {
    const shapes = [];
    for (let k = 1; k <= 5; k++) shapes.push(R('line', 60 * k - 1, 0, 60 * k + 2, 270, false));
    for (let k = 1; k <= 4; k++) shapes.push(R('line', 0, 54 * k - 1, 360, 54 * k + 2, false));
    shapes.push(R('blue', 70, 70, 150, 150), R('sage', 220, 120, 300, 200));
    return { pal: { paper: ['cream paper', [242, 238, 226]], line: ['dark red line', [140, 30, 40]], blue: ['blue square', [60, 100, 170]], sage: ['sage square', [120, 160, 120]] }, bg: 'paper', shapes,
      light: { vig: 0.3, grad: [0.2, 0.2], tex: 0.02, noise: 3, blur: 0.7, warp: 0.5 },
      notes: 'Hard case: lines are 3 px wide, which is under 2 px after the 200 px downscale, so they blend with the paper and may not survive as a palette color. Two solid squares are easy.' };
  } },
  { id: '19-tiny-buttons-and-ribbon', title: 'Three small orange buttons on gray cloth', W: 360, H: 270, target: 'orange', build() {
    const shapes = [R('navy', 0, 215, 360, 270, false), C('orange', 90, 90, 15), C('orange', 180, 170, 15), C('orange', 270, 100, 15)];
    [[40, 40], [130, 50], [215, 40], [320, 60], [60, 150], [140, 120], [330, 160], [230, 180]].forEach(([x, y]) => shapes.push(C('silver', x, y, 4, false)));
    return { pal: { gray: ['gray cloth', [120, 118, 112]], orange: ['orange', [230, 120, 50]], navy: ['navy ribbon', [35, 45, 85]], silver: ['silver sequin', [220, 222, 225]] }, bg: 'gray', shapes,
      light: { vig: 0.35, grad: [0.6, 0.2], tex: 0.04, weave: 0.04, noise: 3.5, blur: 0.9, warp: 0.4 },
      notes: 'Hard case: each button is about 0.7 percent of the image, only just above the 0.5 percent area limit. Eight tiny sequins are far below it.' };
  } },
  { id: '20-white-plate-on-gray', title: 'White plate with a blue rim on a light table', W: 360, H: 270, target: 'blue', build() {
    const shapes = [C('white', 180, 135, 108, false), S('blue', (x, y) => { const d = Math.hypot(x - 180, y - 135); return d <= 108 && d > 90; }), C('white', 180, 135, 90, false)];
    return { pal: { table: ['light gray table', [214, 214, 208]], white: ['plate white', [244, 244, 240]], blue: ['blue rim', [90, 130, 190]] }, bg: 'table', shapes,
      light: { vig: 0.25, grad: [0.9, 0.18], noise: 3, blur: 1.0, warp: 0, tex: 0.02, shadows: [{ kind: 'ellipse', cx: 200, cy: 150, rx: 118, ry: 118, soft: 0.2, depth: 0.12 }], lights: [{ x: 130, y: 85, r: 40, amt: 0.3 }] },
      notes: 'Hard case: near-neutral white plate on a light gray table (a small ΔE) and a soft shadow on one side. The blue rim is one ring-shaped area.' };
  } },
  { id: '21-folded-fabric-stack', title: 'Stack of five folded fabrics', W: 300, H: 400, target: 'mustard', build() {
    const keys = ['navy', 'mustard', 'sage', 'rust', 'cream'], edge = (b, x) => 80 * b + 6 * Math.sin(x / 40 + b);
    const shapes = keys.map((c, b) => S(c, (x, y) => y >= edge(b, x) && y < edge(b + 1, x) + (b === 4 ? 1000 : 0), true, null));
    return { pal: { navy: ['navy', [30, 50, 100]], mustard: ['mustard', [214, 160, 40]], sage: ['sage green', [130, 160, 120]], rust: ['rust', [170, 80, 45]], cream: ['cream', [235, 226, 205]] }, bg: 'navy', shapes,
      light: { vig: 0.35, grad: [0.2, 0.25], tex: 0.03, weave: 0.05, noise: 3.4, blur: 1.0, warp: 0 },
      shade: (x, y) => { const b = Math.min(4, Math.floor(y / 80)), t = (y - 80 * b) / 80; return 0.74 + 0.34 * Math.sin(Math.PI * Math.max(0, Math.min(1, t))); },
      notes: 'Portrait photo. Five stacked fabrics, each folded: a smooth shadow runs through every layer so each color is dark at the fold and bright at the top.' };
  } },
  { id: '22-jelly-beans', title: 'Pink, green and purple jelly beans', W: 360, H: 270, target: 'pink', build(rnd) {
    const order = ['pink', 'lime', 'purple', 'pink', 'purple', 'pink', 'lime', 'purple', 'lime', 'purple', 'lime', 'pink'], shapes = [];
    order.forEach((c, n) => { const x = 50 + 88 * (n % 4) + (rnd() - 0.5) * 16, y = 45 + 90 * Math.floor(n / 4) + (rnd() - 0.5) * 16; shapes.push(E(c, x, y, 27, 14, rnd() * Math.PI)); });
    return { pal: { plate: ['cream plate', [238, 230, 215]], pink: ['pink', [236, 120, 160]], lime: ['lime green', [90, 180, 70]], purple: ['purple', [120, 60, 150]] }, bg: 'plate', shapes,
      light: { vig: 0.3, grad: [-0.7, 0.2], noise: 3, blur: 0.9, warp: 0, tex: 0.025, lights: shapes.map((s) => ({ x: (s.bb[0] + s.bb[2]) / 2 - 8, y: (s.bb[1] + s.bb[3]) / 2 - 4, r: 4, amt: 0.4 })) },
      notes: 'Twelve glossy beans, four of each color, each with a small highlight. Beans are about 1 percent each.' };
  } },
  { id: '23-denim-patchwork', title: 'Patchwork of six denim blues', W: 360, H: 270, target: 'dark', build() {
    const seeds = [[60, 60, 'dark'], [180, 50, 'mid'], [300, 70, 'twin'], [70, 200, 'light'], [190, 190, 'pale'], [310, 205, 'navy']];
    return { pal: { dark: ['dark denim', [50, 70, 110]], mid: ['mid denim', [70, 95, 140]], twin: ['near twin denim', [60, 82, 124]], light: ['light denim', [95, 125, 165]], pale: ['faded denim', [120, 150, 185]], navy: ['ink denim', [35, 50, 85]] }, bg: 'dark', shapes: [],
      fn: (x, y) => { let best = 1e9, c = 'dark'; seeds.forEach(([sx, sy, k]) => { const d = Math.hypot(x - sx, y - sy); if (d < best) { best = d; c = k; } }); return c; }, areas: 1,
      light: { vig: 0.3, grad: [0.3, 0.22], tex: 0.045, weave: 0.06, noise: 3.5, blur: 0.9, warp: 1.5 },
      notes: 'Hard case: six denim blues in six patches, several close together (dark vs near twin, mid vs near twin). Six true colors fill all of k=6, so a lighting split would push one out.' };
  } },
  { id: '24-floral-print', title: 'Pink floral print with cream blooms', W: 360, H: 270, target: 'cream', build() {
    const shapes = [];
    [[70, 80], [180, 80], [290, 80], [70, 190], [180, 190], [290, 190]].forEach(([x, y], n) => {
      shapes.push(C('cream', x, y, 32), C('navy', x, y, 9, false));
      for (const a of [0.8, 0.8 + Math.PI]) shapes.push(E('leaf', x + 58 * Math.cos(a + (n % 2) * 1.2), y + 58 * Math.sin(a + (n % 2) * 1.2), 18, 7, a + (n % 2) * 1.2, false));
    });
    return { pal: { pink: ['dusty pink', [222, 170, 170]], cream: ['cream', [242, 234, 214]], navy: ['navy center', [40, 50, 90]], leaf: ['leaf green', [100, 140, 100]] }, bg: 'pink', shapes,
      light: { vig: 0.3, grad: [0.5, 0.2], tex: 0.03, weave: 0.045, noise: 3.2, blur: 0.9, warp: 1.5 },
      notes: 'A printed floral: six large cream blooms (one area each) with small navy centers and green leaves that are each under the area limit but add up.' };
  } },
  { id: '25-glossy-balls', title: 'Red and blue glossy balls on a gray floor', W: 360, H: 270, target: 'red', build() {
    const shapes = [C('red', 110, 140, 60), C('blue', 250, 150, 55)];
    const sph = (cx, cy, r, x, y) => { const u = (x - cx) / r, v = (y - cy) / r, nz = Math.sqrt(Math.max(0, 1 - u * u - v * v)); return 0.3 + 0.9 * Math.max(0, -0.5 * u - 0.6 * v + 0.62 * nz); };
    return { pal: { floor: ['gray floor', [150, 150, 155]], red: ['ball red', [190, 30, 35]], blue: ['ball blue', [30, 70, 170]] }, bg: 'floor', shapes,
      light: { vig: 0.4, grad: [Math.PI / 2, 0.25], tex: 0.015, noise: 3, blur: 1.1, warp: 0,
        shadows: [{ kind: 'ellipse', cx: 140, cy: 205, rx: 70, ry: 16, soft: 0.5, depth: 0.5 }, { kind: 'ellipse', cx: 278, cy: 212, rx: 66, ry: 15, soft: 0.5, depth: 0.5 }],
        lights: [{ x: 90, y: 112, r: 7, amt: 0.9 }, { x: 232, y: 128, r: 6, amt: 0.9 }] },
      shade: (x, y, c) => (c === 'red' ? sph(110, 140, 60, x, y) : c === 'blue' ? sph(250, 150, 55, x, y) : 1),
      notes: 'Shiny spheres: shading runs from nearly black to bright over each ball and a white highlight sits on top. Each ball is one area.' };
  } },
  { id: '26-quilt-in-window-light', title: 'Four-fabric quilt with sun and shadow', W: 360, H: 360, target: 'cream', build() {
    const keys = ['plum', 'sage', 'cream', 'rust'], shapes = [];
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) shapes.push(R(keys[(i + 2 * j) % 4], i * 120, j * 120, i * 120 + 120, j * 120 + 120));
    return { pal: { plum: ['plum', [110, 50, 92]], sage: ['sage green', [140, 165, 125]], cream: ['cream', [238, 230, 210]], rust: ['rust', [178, 84, 40]] }, bg: 'plum', shapes,
      light: { vig: 0.25, grad: [0.8, 0.1], tex: 0.03, weave: 0.04, noise: 3.2, blur: 0.9, warp: 1.8,
        lights: [{ x: 290, y: 60, r: 80, amt: 0.4 }], shadows: [{ nx: 0.7, ny: 0.7, d: 400, w: 30, soft: 30, depth: 0.45 }] },
      notes: 'A three-by-three quilt in four fabrics lit by a sun patch (top right, washes colors toward white) and a window-frame shadow (lower left). Cream appears in three patches.' };
  } },
];

// ---------- rendering ----------
function render(scene, index) {
  const rnd = mulberry32(0x5EED0000 + index * 7919);
  const def = scene.build(rnd);
  const { W, H } = scene, N = W * H, keys = Object.keys(def.pal), idx = Object.fromEntries(keys.map((k, i) => [k, i]));
  const target = def.target ?? scene.target, L = def.light || {}, shapes = def.shapes;
  const wa = L.warp ?? 1, ph1 = rnd() * 6, ph2 = rnd() * 6;
  const classAt = def.fn ? def.fn : (x, y) => { for (let i = shapes.length - 1; i >= 0; i--) { const s = shapes[i]; if (s.bb && (x < s.bb[0] || x > s.bb[2] || y < s.bb[1] || y > s.bb[3])) continue; if (s.inside(x, y)) return s.c; } return def.bg; };
  const base = new Float32Array(N * 3), cls = new Uint8Array(N), cnt = new Uint8Array(keys.length);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    cnt.fill(0);
    for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) {
      const sx = x + (a + 0.5) / 3, sy = y + (b + 0.5) / 3;
      cnt[idx[classAt(sx + wa * Math.sin(sy * 0.045 + ph1), sy + wa * Math.sin(sx * 0.04 + ph2))]]++;
    }
    let best = 0; for (let k = 1; k < keys.length; k++) if (cnt[k] > cnt[best]) best = k;
    const o = (y * W + x); cls[o] = best;
    for (let k = 0; k < keys.length; k++) if (cnt[k]) for (let ch = 0; ch < 3; ch++) base[o * 3 + ch] += cnt[k] * def.pal[keys[k]][1][ch] / 9;
  }
  // lighting, texture
  const tab = (cell) => { const gw = Math.ceil(W / cell) + 2, gh = Math.ceil(H / cell) + 2, t = new Float32Array(gw * gh); for (let i = 0; i < t.length; i++) t[i] = rnd(); return { cell, gw, t }; };
  const vn = (n, x, y) => { const fx = x / n.cell, fy = y / n.cell, ix = Math.floor(fx), iy = Math.floor(fy), tx = smooth(0, 1, fx - ix), ty = smooth(0, 1, fy - iy), g = (i, j) => n.t[(iy + j) * n.gw + ix + i]; return (g(0, 0) * (1 - tx) + g(1, 0) * tx) * (1 - ty) + (g(0, 1) * (1 - tx) + g(1, 1) * tx) * ty; };
  const nA = tab(28), nB = tab(9), nC = tab(70);
  const cx = W / 2, cy = H / 2, rmax = Math.hypot(cx, cy), [ga, gm] = L.grad || [0, 0];
  const rgb = new Float32Array(N * 3);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const o = y * W + x;
    let m = (1 - (L.vig || 0) * (Math.hypot(x - cx, y - cy) / rmax) ** 2) * (1 + gm * ((x - cx) * Math.cos(ga) + (y - cy) * Math.sin(ga)) / rmax);
    m *= 1 + (L.tex || 0) * ((vn(nA, x, y) * 2 - 1) + 0.6 * (vn(nB, x, y) * 2 - 1)) + (L.weave || 0) * Math.sin(x * 1.5) * Math.sin(y * 1.5) + (L.grain || 0) * Math.sin(y * 0.45 + 8 * vn(nC, x, y));
    for (const s of L.shadows || []) {
      let cov;
      if (s.kind === 'ellipse') cov = 1 - smooth(1 - s.soft / 2, 1 + s.soft / 2, Math.hypot((x - s.cx) / s.rx, (y - s.cy) / s.ry));
      else cov = 1 - smooth(s.w, s.w + s.soft, Math.abs(x * s.nx + y * s.ny - s.d));
      m *= 1 - s.depth * cov;
    }
    if (def.shade) m *= def.shade(x, y, keys[cls[o]]);
    for (let ch = 0; ch < 3; ch++) rgb[o * 3 + ch] = base[o * 3 + ch] * m;
    for (const l of L.lights || []) { const g = (L.lightsScale ?? 1) * l.amt * Math.exp(-((x - l.x) ** 2 + (y - l.y) ** 2) / (2 * l.r * l.r)); if (g > 0.001) for (let ch = 0; ch < 3; ch++) rgb[o * 3 + ch] += (255 - rgb[o * 3 + ch]) * g; }
  }
  // blur (separable Gaussian), then noise
  const sg = L.blur || 0.8, rad = Math.ceil(2 * sg), ker = []; let ks = 0; for (let i = -rad; i <= rad; i++) { const v = Math.exp(-i * i / (2 * sg * sg)); ker.push(v); ks += v; } for (let i = 0; i < ker.length; i++) ker[i] /= ks;
  const tmp = new Float32Array(N * 3), out = Buffer.alloc(N * 3);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let ch = 0; ch < 3; ch++) { let s = 0; for (let i = -rad; i <= rad; i++) s += ker[i + rad] * rgb[(y * W + Math.max(0, Math.min(W - 1, x + i))) * 3 + ch]; tmp[(y * W + x) * 3 + ch] = s; }
  const sn = L.noise ?? 3;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const gl = gauss(rnd);
    for (let ch = 0; ch < 3; ch++) { let s = 0; for (let i = -rad; i <= rad; i++) s += ker[i + rad] * tmp[(Math.max(0, Math.min(H - 1, y + i)) * W + x) * 3 + ch]; out[(y * W + x) * 3 + ch] = Math.max(0, Math.min(255, Math.round(s + sn * (0.75 * gl + 0.5 * gauss(rnd))))); }
  }
  return { def, keys, cls, out, target, idx };
}

// ---------- truth from the class map ----------
function components(mask, W, H) { // 8-connectivity
  const lab = new Int32Array(W * H), res = []; let n = 0;
  for (let s = 0; s < W * H; s++) if (mask[s] && !lab[s]) {
    n++; const st = [s]; lab[s] = n; const px = [];
    while (st.length) { const p = st.pop(); px.push(p); const x = p % W, y = (p - x) / W; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const q = yy * W + xx; if (mask[q] && !lab[q]) { lab[q] = n; st.push(q); } } }
    res.push(px);
  }
  return res;
}
function erode(mask, W, H) { const o = new Uint8Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let ok = 1; for (let dy = -1; dy <= 1 && ok; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; if (!mask[yy * W + xx]) { ok = 0; break; } } o[y * W + x] = ok; } return o; }

fs.mkdirSync(IMG_DIR, { recursive: true });
const images = [], summary = [];
SCENES.forEach((scene, n) => {
  const { def, keys, cls, out, target, idx } = render(scene, n + 1);
  const { W, H } = scene, N = W * H;
  const counts = keys.map(() => 0); for (let i = 0; i < N; i++) counts[cls[i]]++;
  const listed = keys.map((k, i) => ({ k, share: counts[i] / N })).filter((c) => c.share >= MIN_LIST_SHARE).sort((a, b) => b.share - a.share || (a.k < b.k ? -1 : 1));
  const unlisted = keys.map((k, i) => ({ k, share: counts[i] / N })).filter((c) => c.share < MIN_LIST_SHARE && c.share > 0);
  if (listed.length > K) throw new Error(`${scene.id}: ${listed.length} true colors listed, more than k=${K}`);
  if (!listed.some((c) => c.k === target)) throw new Error(`${scene.id}: target ${target} is not a listed color`);
  // target blobs: components that meet the engine limits
  const tm = new Uint8Array(N); for (let i = 0; i < N; i++) tm[i] = cls[i] === idx[target] ? 1 : 0;
  const e2 = erode(erode(tm, W, H), W, H), comps = components(tm, W, H);
  const counted = comps.filter((px) => px.length >= MIN_BLOB_SHARE * N && px.some((p) => e2[p])).length, specks = comps.length - counted;
  const declared = def.areas ?? def.shapes.filter((s) => s.c === target && s.blob).length;
  if (counted !== declared) throw new Error(`${scene.id}: ${declared} blobs drawn but ${counted} components meet the limits (${comps.length} total)`);
  // closest pair of listed truth colors
  let pair = null; for (let a = 0; a < listed.length; a++) for (let b = a + 1; b < listed.length; b++) { const d = de2000(rgb2lab(def.pal[listed[a].k][1]), rgb2lab(def.pal[listed[b].k][1])); if (!pair || d < pair.d) pair = { d, a: def.pal[listed[a].k][0], b: def.pal[listed[b].k][0] }; }
  let notes = def.notes;
  if (pair) notes += ` Closest pair of true colors: ${pair.a} and ${pair.b}, ΔE2000 ${pair.d.toFixed(1)}.`;
  if (specks) notes += ` ${specks} separate speck${specks > 1 ? 's' : ''} of the target color are below the engine limits and are not counted in areas.`;
  if (unlisted.length) notes += ` Not listed (under 0.5 percent of the pixels): ${unlisted.map((c) => `${def.pal[c.k][0]} ${(c.share * 100).toFixed(2)}%`).join(', ')}.`;
  const file = `images/${scene.id}.png`;
  fs.writeFileSync(new URL(file, OUT_DIR), png(out, W, H));
  images.push({ id: scene.id, file, title: scene.title,
    colors: listed.map((c) => ({ name: def.pal[c.k][0], rgb: def.pal[c.k][1], share: +c.share.toFixed(4) })),
    target: { name: def.pal[target][0], rgb: def.pal[target][1], areas: declared }, notes });
  summary.push(`${scene.id.padEnd(30)} ${W}x${H}  colors ${listed.length}  target ${def.pal[target][0]} x${declared}  minΔE00 ${pair ? pair.d.toFixed(1) : '-'}`);
});
const truth = { version: 1, generator: 'tests/eval/make-eval-set.mjs', params: { k: K, colorSpace: 'lab' }, images };
fs.writeFileSync(new URL('truth.json', OUT_DIR), JSON.stringify(truth, null, 2) + '\n');
console.log(summary.join('\n'));
console.log(`${images.length} images, k=${K}, truth.json sha256 ${crypto.createHash('sha256').update(fs.readFileSync(new URL('truth.json', OUT_DIR))).digest('hex').slice(0, 16)}`);

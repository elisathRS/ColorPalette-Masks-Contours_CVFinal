// Fixtures for the "Show in photo" UI tests (docs/ux-spec.md 10.10 F1-F4 + white/black photos). Owner: Vera. Deterministic, noise-free (flat colors),
// so the k-means labels and the expected percentages are exact. 200x200 = 40000 px, so 1% = 400 px.
// Run: node tests/fixtures/make-locate-fixtures.mjs   Writes locate-<name>.png and locate-<name>.json (ground truth computed from the masks).
import fs from 'node:fs';
import zlib from 'node:zlib';

const W = 200, H = 200, N = W * H, HERE = new URL('.', import.meta.url);
const ORANGE = [242, 140, 40], BROWN = [107, 74, 47], GREEN = [63, 163, 77], WHITE = [255, 255, 255], BLACK = [0, 0, 0];

function mulberry32(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function crc32(buf) { let c, crc = ~0; for (let i = 0; i < buf.length; i++) { c = (crc ^ buf[i]) & 0xff; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crc = (crc >>> 8) ^ c; } return ~crc >>> 0; }
function chunk(type, data) { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td)); return Buffer.concat([len, td, crc]); }
function png(rgb) {
  const raw = Buffer.alloc((W * 3 + 1) * H);
  for (let y = 0; y < H; y++) rgb.copy(raw, y * (W * 3 + 1) + 1, y * W * 3, (y + 1) * W * 3);
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

// scene: { bg, blocks:[[x,y,w,h,'o'|'g']], scatter:{count, color:'o'} }. 'o' = the color under test (orange), 'g' = a second color (green).
function build(name, note, { bg = BROWN, blocks, scatter = 0, seed = 7 }) {
  const cls = new Uint8Array(N);                       // 0 bg, 1 orange block, 2 green block, 3 orange scattered
  const rect = ([x, y, w, h, c]) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) cls[j * W + i] = c === 'o' ? 1 : 2; };
  blocks.forEach(rect);
  if (scatter) {   // isolated single pixels on a 3 px grid (never 8-connected), only where the 7x7 neighbourhood is background
    const rnd = mulberry32(seed), pts = [];
    for (let y = 2; y < H - 2; y += 3) for (let x = 2; x < W - 2; x += 3) {
      let ok = true;
      for (let dy = -3; dy <= 3 && ok; dy++) for (let dx = -3; dx <= 3; dx++) { const yy = y + dy, xx = x + dx; if (yy < 0 || xx < 0 || yy >= H || xx >= W || cls[yy * W + xx]) { ok = false; break; } }
      if (ok) pts.push([x, y]);
    }
    for (let i = pts.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [pts[i], pts[j]] = [pts[j], pts[i]]; }
    if (pts.length < scatter) throw new Error(`${name}: only ${pts.length} scatter points for ${scatter}`);
    pts.slice(0, scatter).forEach(([x, y]) => { cls[y * W + x] = 3; });
  }
  const rgb = Buffer.alloc(N * 3), pal = [bg, ORANGE, GREEN, ORANGE];
  for (let i = 0; i < N; i++) pal[cls[i]].forEach((v, c) => { rgb[i * 3 + c] = v; });
  fs.writeFileSync(new URL(`locate-${name}.png`, HERE), png(rgb));
  const orangeBlocks = blocks.filter((b) => b[4] === 'o').map((b) => ({ x: b[0], y: b[1], w: b[2], h: b[3], share: +((b[2] * b[3]) / N).toFixed(4) })).sort((a, b) => b.share - a.share);
  const px = (v) => cls.reduce((s, c) => s + (c === v ? 1 : 0), 0);
  const json = {
    note, size: [W, H], k: 3, bg: '#' + bg.map((v) => v.toString(16).padStart(2, '0')).join(''), orangeRgb: ORANGE,
    orangeShare: +((px(1) + px(3)) / N).toFixed(4), blockShare: +(px(1) / N).toFixed(4), scatteredShare: +(px(3) / N).toFixed(4), orangeBlocks,
    // what the status line must say when the engine counts at most 12 areas per color (see ux-spec 10.3)
    counted: Math.min(12, orangeBlocks.length), coveredPercent: Math.round((orangeBlocks.slice(0, 12).reduce((s, b) => s + b.w * b.h, 0) / N) * 100),
  };
  fs.writeFileSync(new URL(`locate-${name}.json`, HERE), JSON.stringify(json, null, 2) + '\n');
  console.log(name, JSON.stringify({ share: json.orangeShare, blocks: orangeBlocks.length, covered: json.coveredPercent, scattered: json.scatteredShare }));
}

const GREEN_BOX = [150, 130, 40, 40, 'g'];
// F1: 3 orange blocks of 12%, 5%, 2% (4800, 2000, 800 px)
const F1 = [[10, 10, 80, 60, 'o'], [110, 20, 50, 40, 'o'], [20, 120, 40, 20, 'o'], GREEN_BOX];
build('f1-three-blocks', 'F1: one color in exactly 3 blocks (12%, 5%, 2%), nothing scattered. Swatch share = covered = 19%', { blocks: F1 });
build('f1-scattered', 'F1 plus 3% isolated orange pixels. Swatch 22%, covered 19%, scattered 3 points', { blocks: F1, scatter: 1200 });
build('f1-heavy-scatter', 'One 12% block plus 8% isolated pixels: scattered part is 40% of the swatch share (over the C6 hint threshold of 30%)', { blocks: [[10, 10, 80, 60, 'o'], GREEN_BOX], scatter: 3200 });
// F2: one block of 20%
build('f2-one-block', 'F2: one orange block of 20% (8000 px)', { blocks: [[20, 20, 100, 80, 'o'], GREEN_BOX] });
// F3: only isolated pixels (4%): no area reaches 0.5%
build('f3-scattered', 'F3: orange exists only as 1600 isolated single pixels (4%): "Spread in small spots"', { blocks: [GREEN_BOX], scatter: 1600 });
// F4: 11 and 14 blocks, 30 px wide, heights 21..8 (areas 630..240 px = 1.6%..0.6%), all distinct, in 50x40 cells; green box in the last cell
const cellBlocks = (n) => Array.from({ length: n }, (_, i) => [(i % 4) * 50 + 8, Math.floor(i / 4) * 40 + 8, 30, 21 - i, 'o']);
const GREEN_CELL = [158, 168, 30, 20, 'g'];
build('f4-11-blocks', 'F4: 11 orange blocks, each >= 0.6%, none touching', { blocks: [...cellBlocks(11), GREEN_CELL] });
build('f4-14-blocks', 'F4 variant: 14 orange blocks; the engine counts 12, the two smallest go to the scattered remainder', { blocks: [...cellBlocks(14), GREEN_CELL] });
// White-sky and black-shadow photos for outline visibility (L23): same layout, one orange block 80x60 and a green box
build('white-sky', 'White background, orange block 80x60 (12%) and a green box', { bg: WHITE, blocks: [[30, 30, 80, 60, 'o'], GREEN_BOX] });
build('black-shadow', 'Black background, orange block 80x60 (12%) and a green box', { bg: BLACK, blocks: [[30, 30, 80, 60, 'o'], GREEN_BOX] });

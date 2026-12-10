// Generates the "Where this color appears" fixtures with plain Node (zlib), deterministic (seeded PRNG).
// Owner: Alex. Run: node tests/fixtures/make-region-fixtures.mjs
// Writes: discs-on-brown.png/.json   (k=3: brown, orange x3 discs, green)
//         discs-with-yellow.png/.json (k=3: yellow disc merges into orange; shows the "merged hues" case)
// The JSON holds the ground truth computed from the analytic disc masks (exact pixel counts), not hand-typed numbers.
import fs from 'node:fs';
import zlib from 'node:zlib';

const W = 200, H = 200, N = W * H;
const HERE = new URL('.', import.meta.url);

const COLORS = {
  brown: { name: 'brown background', hex: '#6B4A2F', rgb: [107, 74, 47] },
  orange: { name: 'orange', hex: '#F28C28', rgb: [242, 140, 40] },
  green: { name: 'green', hex: '#3FA34D', rgb: [63, 163, 77] },
  yellow: { name: 'banana yellow', hex: '#F2C82E', rgb: [242, 200, 46] },
};

// Discs [cx, cy, r, color]. Never touch each other or the border (>= 8 px gap).
const BASE = [
  [52, 52, 30, 'orange'],   // A
  [150, 48, 24, 'orange'],  // B
  [48, 150, 18, 'orange'],  // C
  [148, 148, 26, 'green'],
];
// Tiny orange disc: survives a 3x3 open (r=5) but is < 0.5 % of the image, so regionMinShare must drop it.
const TINY = [100, 100, 5, 'orange'];
const SCENARIOS = {
  'discs-on-brown': { discs: [...BASE, TINY], note: 'three orange discs (A r30, B r24, C r18), one green disc r26, brown background, one tiny orange disc r5 and 40 isolated orange speckle pixels' },
  // Same layout, disc C turned banana yellow: at k=3 it has no cluster of its own and joins orange.
  'discs-with-yellow': { discs: [BASE[0], BASE[1], [48, 150, 18, 'yellow'], BASE[3], TINY], note: 'like discs-on-brown but disc C is banana yellow (#F2C82E). With k=3 it merges into the orange cluster' },
};

function mulberry32(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function gauss(rnd) { const u = 1 - rnd(), v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }

function crc32(buf) { let c, crc = ~0; for (let i = 0; i < buf.length; i++) { c = (crc ^ buf[i]) & 0xff; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crc = (crc >>> 8) ^ c; } return ~crc >>> 0; }
function chunk(type, data) { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td)); return Buffer.concat([len, td, crc]); }
function png(rgb) {
  const raw = Buffer.alloc((W * 3 + 1) * H);
  for (let y = 0; y < H; y++) { raw[y * (W * 3 + 1)] = 0; rgb.copy(raw, y * (W * 3 + 1) + 1, y * W * 3, (y + 1) * W * 3); }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

function build(name, { discs, note }) {
  const rnd = mulberry32(0xC0102);
  const truth = new Array(N).fill('brown');                  // true class per pixel
  discs.forEach(([cx, cy, r, c], di) => {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) truth[y * W + x] = c + ':' + di;
  });
  // Speckles: 40 isolated pixels on the background, >= 3 px from any disc and from each other.
  const speck = [];
  const isBg = (x, y) => x >= 0 && y >= 0 && x < W && y < H && truth[y * W + x] === 'brown';
  while (speck.length < 40) {
    const x = 4 + Math.floor(rnd() * (W - 8)), y = 4 + Math.floor(rnd() * (H - 8));
    let ok = true;
    for (let dy = -3; dy <= 3 && ok; dy++) for (let dx = -3; dx <= 3; dx++) if (!isBg(x + dx, y + dy)) { ok = false; break; }
    if (ok && speck.every(([sx, sy]) => Math.abs(sx - x) > 3 || Math.abs(sy - y) > 3)) speck.push([x, y]);
  }
  speck.forEach(([x, y]) => { truth[y * W + x] = 'orange:speck'; });

  const rgb = Buffer.alloc(N * 3);
  const SIGMA = 6; // per-channel Gaussian noise, similar to a noisy JPEG after INTER_AREA
  for (let i = 0; i < N; i++) {
    const cls = truth[i].split(':')[0];
    for (let ch = 0; ch < 3; ch++) rgb[i * 3 + ch] = Math.max(0, Math.min(255, Math.round(COLORS[cls].rgb[ch] + SIGMA * gauss(rnd))));
  }
  fs.writeFileSync(new URL(name + '.png', HERE), png(rgb));

  const px = (pred) => truth.filter(pred).length;
  const sh = (n) => +(n / N).toFixed(4);
  const colorPx = (c) => px((t) => t.split(':')[0] === c);
  const MIN_PX = Math.ceil(0.005 * N); // regionMinShare 0.005 of sampled pixels = 200 px here
  const discPx = discs.map(([, , , c], di) => px((t) => t === c + ':' + di));
  const kept = discs.map((d, di) => ({ d, di, n: discPx[di] })).filter((r) => r.n >= MIN_PX);

  // Expected palette (k=3). A color whose true class has its own cluster keeps its own hex; `merge` maps true classes into one swatch.
  const merged = name === 'discs-with-yellow';
  const swatches = merged
    ? [{ name: 'brown', hex: COLORS.brown.hex, classes: ['brown'] },
       { name: 'orange (merged with yellow)', hex: '#F29729', classes: ['orange', 'yellow'], note: 'cluster mean of orange and yellow pixels; dE76 6.5 from #F28C28 and 29.4 from #F2C82E (measured, real opencv.js 4.13.0)' },
       { name: 'green', hex: COLORS.green.hex, classes: ['green'] }]
    : [{ name: 'brown', hex: COLORS.brown.hex, classes: ['brown'] },
       { name: 'orange', hex: COLORS.orange.hex, classes: ['orange'] },
       { name: 'green', hex: COLORS.green.hex, classes: ['green'] }];
  const hexToRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const colors = swatches.map((s) => ({
    name: s.name, hex: s.hex, rgb: hexToRgb(s.hex), share: sh(s.classes.reduce((a, c) => a + colorPx(c), 0)), ...(s.note ? { note: s.note } : {}),
  })).sort((a, b) => b.share - a.share);
  const classOf = (c) => swatches.find((s) => s.classes.includes(c)).hex;
  const regionsFor = (hex) => kept.filter((r) => classOf(r.d[3]) === hex).map((r) => ({
    disc: 'abcdefgh'[r.di], center: [r.d[0], r.d[1]], share: sh(r.n), trueColor: r.d[3],
  })).sort((a, b) => b.share - a.share);
  const regions = Object.fromEntries(colors.map((c) => {
    const isBg = c.hex === COLORS.brown.hex;
    const list = isBg ? [{ disc: null, center: [100, 100], share: c.share, trueColor: 'brown', note: 'one connected region with holes; bbox is the whole image' }] : regionsFor(c.hex);
    return [c.hex, { count: list.length, regions: list, scatteredShare: +(c.share - list.reduce((a, r) => a + r.share, 0)).toFixed(4) }];
  }));
  const out = {
    file: name + '.png', width: W, height: H, note,
    generator: 'tests/fixtures/make-region-fixtures.mjs (seeded, deterministic; counts come from the analytic disc masks)',
    noise: { type: 'gaussian per channel', sigma: SIGMA, speckles: speck.length, speckleColor: COLORS.orange.hex },
    params: { k: 3, colorSpace: 'lab', maxSide: 200, attempts: 3, alphaThreshold: 128, regionMinShare: 0.005, regionOpen: 3 },
    minRegionPixels: MIN_PX,
    colors,
    regions,
    dropped: { tinyDisc: { center: [100, 100], pixelsBeforeOpen: discPx[discs.length - 1], pixelsAfterOpen: 77, share: 0.0019, reason: 'below regionMinShare (200 px), still counted in the orange color share' }, speckles: { count: speck.length, reason: 'removed by the 3x3 open, still counted in the orange color share' } },
    tolerance: { rgbPerChannel: 4, deltaE76: 3, colorShare: 0.01, regionShare: 0.003, centroidPx: 2, regionCounts: 'exact' },
    howToCompare: 'Sort colors by hex or match each expected color to its nearest center (k-means order is random). For every color compare region count exactly, region shares sorted descending within regionShare, centroids within centroidPx. Colors with an unbroken background region (brown) compare share only.',
    verified: 'real opencv.js 4.13.0 in Node, 2026-12-10: float Lab k-means k=3 attempts=3, 3x3 MORPH_RECT open, connectedComponentsWithStats (8-connectivity). Region pixel counts after open are 4 to 12 px below the analytic disc counts (corner shave).',
  };
  fs.writeFileSync(new URL(name + '.json', HERE), JSON.stringify(out, null, 2) + '\n');
  return out;
}

for (const [name, s] of Object.entries(SCENARIOS)) {
  const o = build(name, s);
  console.log(name, JSON.stringify(o.colors.map((c) => [c.hex, c.share])));
}

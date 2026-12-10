// Known-answer + leak test for the "Where this color appears" output of public/worker/extract-palette.js
// (params.regions: labelMap + per-color regions) against the real OpenCV.js 4.13.0 in Node.
// Owner: Iris (opencvjs-expert). Same loading pattern as extract-palette.node.test.cjs (global Module, then require).
// Contract: Atlas task card + amendment 2026-12-10; numbers from docs/color-rules.md and tests/fixtures/discs-*.json (Alex).
// Run:  OPENCV_JS=public/vendor/opencv-4.13.0/opencv.js node tests/unit/extract-regions.node.test.cjs
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const zlib = require('node:zlib');

const OPENCV_JS = process.env.OPENCV_JS;
if (!OPENCV_JS) {
  console.log('SKIP: set OPENCV_JS=/path/to/opencv.js (official 4.13.0 build) to run this test.');
  process.exit(0);
}
if (!fs.existsSync(OPENCV_JS)) {
  console.error('FAIL: OPENCV_JS does not exist: ' + OPENCV_JS);
  process.exit(1);
}

const ROOT = path.resolve(__dirname, '..', '..');
let failures = 0;
function check(cond, msg) {
  console.log((cond ? 'PASS ' : 'FAIL ') + msg);
  if (!cond) { failures++; process.exitCode = 1; }
}
const maxDiff = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));
const nearest = (colors, rgb) => {
  let bi = -1, bd = Infinity;
  colors.forEach((c, i) => { const d = maxDiff(c.rgb, rgb); if (d < bd) { bd = d; bi = i; } });
  return { i: bi, d: bd };
};

/** Decode the 8-bit RGB / RGBA, filter-0 PNGs written by tests/fixtures/make-region-fixtures.mjs into RGBA. */
function decodePng(file) {
  const b = fs.readFileSync(file);
  let o = 8, w = 0, h = 0, ct = 0; const idat = [];
  while (o < b.length) {
    const n = b.readUInt32BE(o), t = b.toString('ascii', o + 4, o + 8), d = b.subarray(o + 8, o + 8 + n);
    if (t === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); ct = d[9]; if (d[8] !== 8) throw new Error('bit depth ' + d[8]); }
    if (t === 'IDAT') idat.push(d);
    o += 12 + n;
  }
  const raw = zlib.inflateSync(Buffer.concat(idat)), ch = ct === 6 ? 4 : 3, px = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    const r0 = y * (w * ch + 1);
    if (raw[r0] !== 0) throw new Error('unsupported PNG filter ' + raw[r0]);
    for (let x = 0; x < w; x++) { const s = r0 + 1 + x * ch; px.set([raw[s], raw[s + 1], raw[s + 2], ch === 4 ? raw[s + 3] : 255], (y * w + x) * 4); }
  }
  return { px, w, h };
}

/** w×h RGBA canvas filled with bg; shapes are painted in order. */
function canvas(w, h, bg) {
  const px = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) px.set([bg[0], bg[1], bg[2], 255], i * 4);
  const put = (x, y, c, a = 255) => { if (x >= 0 && y >= 0 && x < w && y < h) px.set([c[0], c[1], c[2], a], (y * w + x) * 4); };
  let count = 0;
  return {
    px,
    disc(cx, cy, r, c) { count = 0; for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) { put(x, y, c); count++; } return count; },
    rect(x0, y0, rw, rh, c, a) { for (let y = y0; y < y0 + rh; y++) for (let x = x0; x < x0 + rw; x++) put(x, y, c, a); },
  };
}

const ORANGE = [240, 140, 40], BROWN = [90, 55, 30];
const W = 200, H = 150;
const DISCS = [{ cx: 50, cy: 50, r: 30 }, { cx: 140, cy: 45, r: 22 }, { cx: 100, cy: 115, r: 14 }];

function run() {
  const cv = globalThis.cv;
  globalThis.self = globalThis;
  for (const f of ['public/worker/color-convert.js', 'public/worker/extract-palette.js']) {
    vm.runInThisContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), { filename: f });
  }
  const { extractPalette } = self;

  // API presence in the vendored build (task card: verify before relying on it)
  const api = ['morphologyEx', 'getStructuringElement', 'morphologyDefaultBorderValue', 'connectedComponentsWithStats', 'findContours', 'approxPolyDP', 'arcLength', 'MatVector'];
  check(api.every((n) => typeof cv[n] === 'function') && cv.MORPH_OPEN === 2 && cv.MORPH_RECT === 0 && cv.RETR_EXTERNAL === 0 && cv.CHAIN_APPROX_SIMPLE === 2
    && cv.CC_STAT_LEFT === 0 && cv.CC_STAT_AREA === 4,
    `4.13.0 exposes ${api.join(', ')}, MORPH_OPEN/RECT, RETR_EXTERNAL, CHAIN_APPROX_SIMPLE, CC_STAT_*`);

  // ---- (1) Alex's known-answer fixtures (noise sigma 6, speckles, tiny disc) ----------------------------------
  for (const name of ['discs-on-brown', 'discs-with-yellow']) {
    const spec = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', name + '.json'), 'utf8'));
    const { px, w, h } = decodePng(path.join(ROOT, 'tests', 'fixtures', spec.file));
    const tol = spec.tolerance, pp = spec.params;
    const r = extractPalette(px, w, h, { k: pp.k, colorSpace: pp.colorSpace, attempts: pp.attempts, alphaThreshold: pp.alphaThreshold, regions: true, regionMinShare: pp.regionMinShare });
    check(r.colors.length === spec.colors.length && r.labelMap.length === w * h && r.labelWidth === w && r.labelHeight === h
      && r.labelMap.every((v) => v < r.colors.length) && r.regions.length === r.colors.length,
      `[${name}] ${r.colors.length} colors, labelMap ${r.labelMap.length} = ${w}×${h}, all indices valid, regions aligned`);
    for (const ec of spec.colors) {
      const m = nearest(r.colors, ec.rgb), got = r.colors[m.i], regs = r.regions[m.i];
      const want = spec.regions[ec.hex];
      check(m.d <= tol.rgbPerChannel && Math.abs(got.share - ec.share) <= tol.colorShare,
        `[${name}] ${ec.name}: ${got.hex} (±${m.d}) share ${got.share.toFixed(4)} vs ${ec.share}`);
      check(regs.length === want.count, `[${name}] ${ec.name}: ${regs.length} regions, expected exactly ${want.count}`);
      const ws = want.regions.slice().sort((a, b) => b.share - a.share);
      let ok = regs.every((g, i) => i === 0 || regs[i - 1].area >= g.area);
      const notes = [];
      regs.forEach((g, i) => {
        const e = ws[i]; if (!e) { ok = false; return; }
        if (Math.abs(g.share - e.share) > tol.regionShare || g.share !== g.area / r.sampled) ok = false;
        const frame = g.bbox.join() === `0,0,${w},${h}`;
        if (frame) { if (g.points.length !== 0) ok = false; } // whole-image frame: no outline; compare share only
        else {
          const cx = g.bbox[0] + (g.bbox[2] - 1) / 2, cy = g.bbox[1] + (g.bbox[3] - 1) / 2;
          if (Math.abs(cx - e.center[0]) > tol.centroidPx || Math.abs(cy - e.center[1]) > tol.centroidPx) ok = false;
          if (g.points.length < 8 || g.points.length > 400 || g.points.length % 2) ok = false;
        }
        notes.push(`${g.share.toFixed(4)}/${e.share}${frame ? ' frame' : ' @' + g.bbox}`);
      });
      check(ok, `[${name}] ${ec.name}: region shares ±${tol.regionShare}, area desc, share = area/sampled, centres ±${tol.centroidPx} px, outline 4..200 pts (frame: none): ${notes.join('; ')}`);
    }
    // Shares of kept regions never exceed the color share; the rest is "scattered".
    check(r.regions.every((regs, i) => regs.reduce((s, g) => s + g.area, 0) <= Math.round(r.colors[i].share * r.sampled)),
      `[${name}] sum of region areas ≤ color pixel count for every color`);
  }

  // ---- (2) clean synthetic discs: exact pixel areas, bbox, labelMap semantics ---------------------------------
  const img = canvas(W, H, BROWN);
  const discPx = DISCS.map((d) => img.disc(d.cx, d.cy, d.r, ORANGE)); // analytic pixel counts
  img.rect(180, 130, 8, 8, ORANGE);  // 64 px < minPx = ceil(0.005·30000) = 150
  img.rect(10, 130, 2, 2, ORANGE);   // removed by the 3×3 open
  for (const colorSpace of ['lab', 'rgb']) {
    const r = extractPalette(img.px, W, H, { k: 2, colorSpace, regions: true });
    const o = nearest(r.colors, ORANGE), b = nearest(r.colors, BROWN);
    check(r.colors.length === 2 && o.d <= 4 && b.d <= 4 && b.i === 0 && o.i === 1,
      `[${colorSpace}] 2 colors, brown first, orange second: ${r.colors.map((c) => c.hex + ' ' + c.share.toFixed(3)).join(', ')}`);
    check(r.labelMap instanceof Uint8Array && r.labelMap.length === W * H && r.labelMap.byteOffset === 0
      && r.labelMap.buffer.byteLength === W * H && r.labelMap.buffer !== cv.HEAPU8.buffer,
      `[${colorSpace}] labelMap is a fresh Uint8Array(${W * H}) owning its buffer (not the Wasm heap)`);
    const cnt = new Array(r.colors.length).fill(0); for (const v of r.labelMap) cnt[v]++;
    check(cnt.every((c, i) => Math.abs(c / r.sampled - r.colors[i].share) < 1e-12),
      `[${colorSpace}] labelMap counts = shares (${cnt.join('/')}); the open does not relabel pixels`);
    check(r.labelMap[50 * W + 50] === o.i && r.labelMap[0] === b.i && r.labelMap[131 * W + 11] === o.i,
      `[${colorSpace}] disc centre -> orange, corner -> brown, speckle pixel still labelled orange`);
    const or = r.regions[o.i];
    const sorted = DISCS.map((d, i) => ({ ...d, px: discPx[i] })).sort((a, c) => c.r - a.r);
    let ok = or.length === 3; const msgs = [];
    or.forEach((g, i) => {
      const d = sorted[i];
      if (!d || g.area > d.px || d.px - g.area > 12 || g.share !== g.area / r.sampled) ok = false; // open shaves 4–12 px (Alex)
      // the open shaves the 1-px tips at cx±r / cy±r, so each side may move in by 1 px
      const [bx, by, bw, bh] = g.bbox;
      if (bx - (d.cx - d.r) > 1 || bx < d.cx - d.r || by - (d.cy - d.r) > 1 || by < d.cy - d.r || 2 * d.r + 1 - bw > 2 || bw > 2 * d.r + 1 || 2 * d.r + 1 - bh > 2 || bh > 2 * d.r + 1) ok = false;
      const pts = g.points;
      if (pts.length % 2 || pts.length / 2 < 4 || pts.length / 2 > 200 || !pts.every(Number.isInteger)) ok = false;
      for (let k = 0; k < pts.length; k += 2) if (pts[k] < g.bbox[0] || pts[k] >= g.bbox[0] + g.bbox[2] || pts[k + 1] < g.bbox[1] || pts[k + 1] >= g.bbox[1] + g.bbox[3]) ok = false;
      msgs.push(`r=${d.r}: ${g.area}/${d.px} px, bbox ${g.bbox}, ${pts.length / 2} pts`);
    });
    check(ok, `[${colorSpace}] orange: 3 regions (8×8 below minPx, 2×2 opened away), pixel areas ≤ disc and ≥ disc−12, bbox = disc extent minus the opened tips (≤1 px per side), outline in bbox: ${msgs.join('; ')}`);
    const br = r.regions[b.i];
    check(br.length === 1 && br[0].bbox.join() === `0,0,${W},${H}` && br[0].points.length === 0 && br[0].area <= cnt[b.i] && cnt[b.i] - br[0].area < 50,
      `[${colorSpace}] brown: 1 frame region, holes excluded (area ${br[0] && br[0].area} of ${cnt[b.i]} px), no outline`);
    check(JSON.stringify(Object.keys(r).sort()) === JSON.stringify(['colors', 'compactness', 'labelHeight', 'labelMap', 'labelWidth', 'regions', 'sampled']),
      `[${colorSpace}] result keys: ${Object.keys(r).join(', ')}`);
    const clone = structuredClone(r);
    check(clone.labelMap.length === W * H && clone.regions[o.i].length === 3, `[${colorSpace}] result survives structuredClone`);
  }
  // regionMinShare lowers minPx: the 8×8 square (64 px) appears at 0.001 (minPx 30)
  {
    const r = extractPalette(img.px, W, H, { k: 2, colorSpace: 'rgb', regions: true, regionMinShare: 0.001 });
    const areas = r.regions[nearest(r.colors, ORANGE).i].map((x) => x.area);
    check(areas.length === 4 && areas[3] === 64, `regionMinShare 0.001 keeps the 8×8 square (areas ${areas.join(', ')})`);
    const r0 = extractPalette(img.px, W, H, { k: 2, colorSpace: 'rgb', regions: true, regionMinShare: 0 });
    const a0 = r0.regions[nearest(r0.colors, ORANGE).i].map((x) => x.area);
    check(a0.length === 4 && a0.every((a) => a >= 9), `regionMinShare 0 still applies the 9 px floor; the opened 2×2 never appears (areas ${a0.join(', ')})`);
  }
  // k > distinct colors: same-HEX centres are merged, labelMap must follow the merge
  {
    let ok = true; let info = '';
    for (let t = 0; t < 5; t++) {
      const r = extractPalette(img.px, W, H, { k: 6, colorSpace: 'lab', regions: true });
      const o = nearest(r.colors, ORANGE);
      if (r.colors.length !== 2 || !r.labelMap.every((v) => v < r.colors.length) || r.regions[o.i].length !== 3) ok = false;
      info = `${r.colors.length} colors, orange regions ${r.regions[o.i].length}`;
    }
    check(ok, `k=6 on a 2-color image, 5 runs: raw labels remapped to the merged sorted index (${info})`);
  }
  // regions:false (default) keeps today's output shape exactly
  {
    const a = extractPalette(img.px, W, H, { k: 2, colorSpace: 'rgb' });
    const b = extractPalette(img.px, W, H, { k: 2, colorSpace: 'rgb', regions: false });
    check(JSON.stringify(Object.keys(a).sort()) === '["colors","compactness","sampled"]' && JSON.stringify(Object.keys(b).sort()) === '["colors","compactness","sampled"]',
      `regions omitted / false: keys ${Object.keys(a).join(', ')}`);
  }
  // transparent pixels -> 255 (NO_LABEL), never in a mask, and share uses sampled as denominator
  {
    const t = canvas(60, 40, BROWN);
    t.disc(30, 20, 12, ORANGE);
    t.rect(0, 0, 20, 40, [255, 0, 255], 0); // left third fully transparent
    const r = extractPalette(t.px, 60, 40, { k: 2, colorSpace: 'rgb', regions: true });
    const nNo = r.labelMap.filter((v) => v === 255).length;
    check(nNo === 800 && r.labelMap.every((v) => v === 255 || v < r.colors.length) && r.sampled === 1600,
      `alpha < threshold -> labelMap 255 (${nNo} px), the rest valid indices`);
    const regs = r.regions.flat();
    check(regs.every((g) => g.bbox[0] >= 20 && g.share === g.area / 1600) && regs.some((g) => g.points.length > 0),
      `regions never cover transparent pixels; share = area/sampled (${regs.map((g) => g.area + '@' + g.bbox).join(' | ')})`);
  }
  // single opaque pixel path: labelMap filled, region below the 9 px floor (no crash)
  {
    const one = new Uint8ClampedArray(4 * 4 * 4); one.set([200, 100, 50, 255], 4 * 5);
    const r = extractPalette(one, 4, 4, { k: 4, regions: true });
    check(r.labelMap.length === 16 && r.labelMap[5] === 0 && r.labelMap.filter((v) => v === 255).length === 15 && r.regions.length === 1 && r.regions[0].length === 0,
      '1 opaque pixel: labelMap[5]=0, others 255, regions [[]]');
  }
  // caps: at most 12 regions per color (area desc), ≤ 200 points per outline
  {
    const g = canvas(400, 100, BROWN);
    for (let i = 0; i < 20; i++) g.rect(5 + i * 19, 5, 8 + (i % 7), 8 + (i % 7), ORANGE); // 20 squares, 8..14 px wide
    g.rect(2, 40, 396, 6, ORANGE); for (let x = 2; x < 396; x += 6) g.rect(x, 46, 3, 40, ORANGE); // comb, 3-px teeth
    const r = extractPalette(g.px, 400, 100, { k: 2, colorSpace: 'rgb', regions: true, regionMinShare: 0 });
    const oi = nearest(r.colors, ORANGE).i, o = r.regions[oi];
    check(o.length === 12 && o.every((x, i) => i === 0 || o[i - 1].area >= x.area) && o[11].area === 121,
      `20 squares + comb -> 12 regions, area desc (${o.map((x) => x.area).join(', ')})`);
    const comb = o[0];
    check(comb.bbox.join() === '2,40,396,46' && comb.points.length / 2 <= 200 && comb.points.length / 2 >= 100,
      `comb outline simplified to ${comb.points.length / 2} points (≤ 200), bbox ${comb.bbox}`);
    const m = new cv.Mat(100, 400, cv.CV_8UC1), cs = new cv.MatVector(), hi = new cv.Mat();
    try {
      const L = r.labelMap, d = m.data;
      for (let i = 0; i < L.length; i++) d[i] = L[i] === oi ? 255 : 0;
      cv.findContours(m, cs, hi, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);
      let maxRows = 0; for (let i = 0; i < cs.size(); i++) { const c = cs.get(i); maxRows = Math.max(maxRows, c.rows); c.delete(); }
      check(maxRows > 200, `raw comb contour has ${maxRows} vertices (> 200), so the 200-point cap was exercised`);
    } finally { m.delete(); cs.delete(); hi.delete(); }
  }
  // Touching all four edges is not a frame (Alex review, Atlas 2026-12-10): only a true background frame
  // (≥ 98 % of the map, or an outer contour = the 4 image corners) has points []. Fails with the old bbox-only rule.
  {
    const inImg = (pts) => pts.every((v, i) => v >= 0 && v < (i % 2 ? H : W));
    // L-shape: left bar x 0..39 (full height) + bottom bar y 110..149 (full width). bbox = whole image, area 12 400 px (41 %).
    const L = canvas(W, H, BROWN);
    L.rect(0, 0, 40, H, ORANGE); L.rect(0, 110, W, 40, ORANGE);
    const rl = extractPalette(L.px, W, H, { k: 2, colorSpace: 'rgb', regions: true });
    const lo = rl.regions[nearest(rl.colors, ORANGE).i];
    const nearInner = (pts) => { for (let i = 0; i < pts.length; i += 2) if (Math.abs(pts[i] - 40) <= 2 && Math.abs(pts[i + 1] - 109) <= 2) return true; return false; };
    check(lo.length === 1 && lo[0].bbox.join() === `0,0,${W},${H}` && lo[0].area === 12400 && lo[0].points.length >= 12 && inImg(lo[0].points) && nearInner(lo[0].points),
      `L-shape touching all 4 edges keeps its outline (area ${lo[0] && lo[0].area}, ${lo[0] && lo[0].points.length / 2} pts incl. the inner corner)`);
    const lb = rl.regions[nearest(rl.colors, BROWN).i];
    check(lb.length === 1 && lb[0].bbox.join() === `40,0,${W - 40},110` && lb[0].points.length >= 8, `L-shape test: brown is a plain rectangle region (bbox ${lb[0] && lb[0].bbox})`);
    // Diagonal band from the top-left to the bottom-right corner, 25 px tall.
    const D = canvas(W, H, BROWN);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (Math.abs(y - x * (H - 1) / (W - 1)) <= 12) D.rect(x, y, 1, 1, ORANGE);
    const rd = extractPalette(D.px, W, H, { k: 2, colorSpace: 'rgb', regions: true });
    const dor = rd.regions[nearest(rd.colors, ORANGE).i];
    check(dor.length === 1 && dor[0].bbox.join() === `0,0,${W},${H}` && dor[0].area < 0.98 * W * H && dor[0].points.length >= 8 && inImg(dor[0].points),
      `diagonal band touching all 4 edges keeps its outline (area ${dor[0] && dor[0].area}, ${dor[0] && dor[0].points.length / 2} pts)`);
    // ≥ 98 % rule: a 4×4 orange dot (16 px) on brown, brown area ≥ 98 % -> frame, no outline even with the dot's hole.
    const F = canvas(W, H, BROWN); F.rect(100, 70, 4, 4, ORANGE);
    const rf = extractPalette(F.px, W, H, { k: 2, colorSpace: 'rgb', regions: true, regionMinShare: 0 });
    const fb = rf.regions[nearest(rf.colors, BROWN).i];
    check(fb.length === 1 && fb[0].area >= 0.98 * W * H && fb[0].points.length === 0, `near-full background (${fb[0] && fb[0].area} px) is a frame: points []`);
  }
  // Tiny edge strips (Forge stress run): with the old eps = max(1, 0.5 %·perimeter), approxPolyDP gave 2 vertices
  // (bbox [66,0,10,2] -> [66,0,75,1]). Every non-frame outline must have ≥ 4 vertices; < 4 falls back to the bbox rectangle.
  {
    const E = canvas(W, H, BROWN);
    const strips = [[66, 0, 10, 2], [0, 40, 2, 10], [120, 148, 12, 2], [198, 90, 2, 6], [30, 0, 5, 2]];
    for (const [x, y, sw, sh] of strips) E.rect(x, y, sw, sh, ORANGE);
    const corners = ([x, y, w, h]) => [`${x},${y}`, `${x + w - 1},${y}`, `${x + w - 1},${y + h - 1}`, `${x},${y + h - 1}`].sort().join(' ');
    const ptsSet = (p) => { const a = []; for (let i = 0; i < p.length; i += 2) a.push(`${p[i]},${p[i + 1]}`); return a.sort().join(' '); };
    const rectOf = ([x, y, w, h]) => [x, y, x + w - 1, y, x + w - 1, y + h - 1, x, y + h - 1].join();
    const runStrips = (label, exact) => {
      const re = extractPalette(E.px, W, H, { k: 2, colorSpace: 'rgb', regions: true, regionMinShare: 0 });
      const eo = re.regions[nearest(re.colors, ORANGE).i];
      const byBox = new Map(eo.map((g) => [g.bbox.join(), g]));
      let ok = eo.length === strips.length; const msgs = [];
      for (const s of strips) {
        const g = byBox.get(s.join());
        // the polygon is the 4 bbox corners (any winding); via the fallback it is exactly bboxOutline's order
        if (!g || g.area !== s[2] * s[3] || g.points.length !== 8 || (exact ? g.points.join() !== rectOf(s) : ptsSet(g.points) !== corners(s))) ok = false;
        msgs.push(`${s} -> ${g ? '[' + g.points + ']' : 'missing'}`);
      }
      check(ok, `${label}: thin edge strips (regionMinShare 0) have the 4 bbox corners as outline: ${msgs.join('; ')}`);
      check(re.regions.flat().every((g) => g.points.length === 0 || (g.points.length >= 8 && g.points.length % 2 === 0)),
        `${label}: every outline is [] (frame) or has ≥ 4 vertices`);
    };
    runStrips('capped eps', false);
    // Force the < 4-vertex case (eps ×20 collapses a 2-px strip to a segment) so the bbox fallback stays covered.
    const realApprox = cv.approxPolyDP;
    let collapsed = 0;
    cv.approxPolyDP = function (src, dst, eps, closed) { realApprox.call(this, src, dst, eps * 20, closed); if (dst.rows < 4) collapsed++; };
    try { runStrips('forced collapse -> bbox fallback', true); } finally { cv.approxPolyDP = realApprox; }
    check(collapsed >= strips.length, `the forced run really produced < 4-vertex simplifications (${collapsed})`);
  }
  // Outline fidelity (Sable's review: orange fringe outside the outline). Every boundary pixel of the OPENED disc mask (what
  // the polygon traces) lies within 1 label px of the simplified polygon. The old eps (max(1, 0.5 %·perimeter)) gave 1.015 px at r=45.
  {
    const segD = (px, py, ax, ay, bx, by) => {
      const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
      const t = L ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L)) : 0;
      return Math.hypot(px - ax - t * dx, py - ay - t * dy);
    };
    const polyD = (x, y, p) => { let d = Infinity; const n = p.length / 2; for (let i = 0; i < n; i++) { const j = (i + 1) % n; d = Math.min(d, segD(x, y, p[2 * i], p[2 * i + 1], p[2 * j], p[2 * j + 1])); } return d; };
    let ok = true; const msgs = [];
    for (const r of [45, 30, 22, 14, 8]) {
      const D = canvas(W, H, BROWN); D.disc(100, 75, r, ORANGE);
      const rr = extractPalette(D.px, W, H, { k: 2, colorSpace: 'rgb', regions: true, regionMinShare: 0 });
      const oi = nearest(rr.colors, ORANGE).i, g = rr.regions[oi][0];
      // rebuild the opened mask exactly as the pipeline does
      const m = new cv.Mat(H, W, cv.CV_8UC1), o = new cv.Mat(), k = cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(3, 3));
      let O;
      try {
        const d = m.data; for (let i = 0; i < W * H; i++) d[i] = rr.labelMap[i] === oi ? 255 : 0;
        cv.morphologyEx(m, o, cv.MORPH_OPEN, k, new cv.Point(-1, -1), 1, cv.BORDER_CONSTANT, cv.morphologyDefaultBorderValue());
        O = o.data.slice();
      } finally { m.delete(); o.delete(); k.delete(); }
      const on = (x, y) => x >= 0 && y >= 0 && x < W && y < H && O[y * W + x] > 0;
      let mx = 0, nb = 0;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        if (on(x, y) && (!on(x + 1, y) || !on(x - 1, y) || !on(x, y + 1) || !on(x, y - 1))) { nb++; mx = Math.max(mx, polyD(x, y, g.points)); }
      }
      if (!g || mx > 1 || nb < 8) ok = false;
      msgs.push(`r=${r}: ${g.points.length / 2} pts, max ${mx.toFixed(3)} px over ${nb} boundary px`);
    }
    check(ok, `disc outlines hug the pixels: every opened-boundary pixel within 1 label px of the polygon (${msgs.join('; ')})`);
  }
  // bad params
  {
    const code = (fn) => { try { fn(); return 'no error'; } catch (e) { return e.code; } };
    check(code(() => extractPalette(img.px, W, H, { regions: 'yes' })) === 'BAD_INPUT', 'regions must be boolean -> BAD_INPUT');
    check(code(() => extractPalette(img.px, W, H, { regions: true, regionMinShare: 'x' })) === 'BAD_INPUT', 'regionMinShare non-number -> BAD_INPUT');
    check(code(() => extractPalette(img.px, W, H, { k: 2, regions: true, regionMinShare: 5 })) === 'no error', 'regionMinShare is clamped to 0..1');
  }

  // ---- (3) leak test: 50 runs with regions + 5 injected findContours failures -----------------------------
  // Probes: heap length, a 256 KB Mat (large leaks), a 16-byte _malloc (a leaked contours.get(i) wrapper is a
  // ~64-byte Mat header the large probe cannot see; mutation-checked 2026-12-10: +611 KB drift when get() wrappers
  // are not deleted). dlmalloc may reuse a lower chunk, so the small probe asserts "no upward drift", not equality.
  // Plus a direct spy: every Mat returned by MatVector.get must be deleted.
  const probeAddr = () => { const m = new cv.Mat(256, 256, cv.CV_8UC4); try { return m.data.byteOffset; } finally { m.delete(); } };
  const smallAddr = () => { const a = cv._malloc(16); cv._free(a); return a; };
  const big = canvas(400, 300, BROWN);
  for (let i = 0; i < 12; i++) big.disc(30 + (i % 6) * 65, 60 + Math.floor(i / 6) * 150, 20 + i, ORANGE);
  big.rect(0, 280, 400, 20, [42, 157, 143]);
  extractPalette(big.px, 400, 300, { k: 6, regions: true }); // warm-up
  const heap0 = cv.HEAPU8.length, addr0 = probeAddr(), small0 = smallAddr();
  const heaps = [], ms = [];
  const realFind = cv.findContours, realGet = cv.MatVector.prototype.get;
  const gotten = [];
  cv.MatVector.prototype.get = function () { const m = realGet.apply(this, arguments); gotten.push(m); return m; };
  let injected = 0;
  try {
    for (let i = 0; i < 50; i++) {
      if (i % 10 === 5) {
        let calls = 0;
        cv.findContours = function () { if (++calls === 2) throw new Error('injected'); return realFind.apply(this, arguments); };
        try { extractPalette(big.px, 400, 300, { k: 4, regions: true }); } catch (e) { if (e.code === 'KMEANS_FAILED') injected++; } finally { cv.findContours = realFind; }
      }
      const t = process.hrtime.bigint();
      extractPalette(big.px, 400, 300, { k: i % 3 ? 6 : 12, colorSpace: i % 2 ? 'rgb' : 'lab', attempts: 3, regions: true }); // k=12 pinned (Forge)
      ms.push(Number(process.hrtime.bigint() - t) / 1e6);
      heaps.push(cv.HEAPU8.length);
    }
  } finally { cv.MatVector.prototype.get = realGet; cv.findContours = realFind; }
  const addr1 = probeAddr(), small1 = smallAddr();
  check(injected === 5, `injected findContours failure surfaces as KMEANS_FAILED (${injected}/5)`);
  check(gotten.length > 1000 && gotten.every((m) => m.isDeleted()), `every MatVector.get() wrapper was deleted (${gotten.length} wrappers, incl. failure paths)`);
  check(heaps.every((h) => h === heap0), `50 runs with regions: cv.HEAPU8.length flat at ${heap0} (min ${Math.min(...heaps)}, max ${Math.max(...heaps)})`);
  check(addr0 === addr1, `50 runs with regions (+5 failures): 256 KB probe at the same heap address (${addr0} vs ${addr1})`);
  check(small1 - small0 < 1024, `50 runs with regions: 16-byte malloc probe did not drift up (${small0} -> ${small1})`);

  // timing: typical app input with and without regions
  {
    const app = canvas(200, 150, BROWN); for (const d of DISCS) app.disc(d.cx, d.cy, d.r, ORANGE);
    const med = (regions) => { const t = []; for (let i = 0; i < 10; i++) { const s = process.hrtime.bigint(); extractPalette(app.px, 200, 150, { k: 6, attempts: 3, regions }); t.push(Number(process.hrtime.bigint() - s) / 1e6); } t.sort((a, b) => a - b); return t[5]; };
    console.log(`INFO timing 200×150 lab k=6 attempts=3: without regions ${med(false).toFixed(1)} ms, with regions ${med(true).toFixed(1)} ms; 400×300 with regions median ${ms.sort((a, b) => a - b)[25].toFixed(1)} ms`);
    // Generous regression guard (Forge): worst app size 400×300, k=12, attempts=3, regions on. Median of 5 < 2000 ms.
    const t12 = [];
    for (let i = 0; i < 5; i++) { const s = process.hrtime.bigint(); extractPalette(big.px, 400, 300, { k: 12, attempts: 3, regions: true }); t12.push(Number(process.hrtime.bigint() - s) / 1e6); }
    t12.sort((a, b) => a - b);
    check(t12[2] < 2000, `400×300 lab k=12 attempts=3 regions: median ${t12[2].toFixed(1)} ms < 2000 ms (runs ${t12.map((x) => x.toFixed(0)).join(', ')})`);
  }

  console.log(failures ? `${failures} check(s) failed` : 'ALL CHECKS PASSED');
}

globalThis.Module = { onRuntimeInitialized() { setImmediate(() => { try { run(); } catch (e) { console.error('FAIL (uncaught):', e); process.exitCode = 1; } }); } };
globalThis.cv = require(path.resolve(OPENCV_JS));

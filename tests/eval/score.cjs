// Scores the app on the evaluation set (docs/evaluation.md) and writes public/eval/results.json (+ thumbs, failure overlays).
// Owner: Vera (qa-test-engineer). Contract: docs/ux-spec.md 11.3.8 (fields may be added, never renamed).
// Run:  OPENCV_JS=public/vendor/opencv-4.13.0/opencv.js node tests/eval/score.cjs      (or: npm run eval, with OPENCV_JS set)
//
// What runs: the REAL self.extractPalette from public/worker/extract-palette.js on the real vendored OpenCV.js 4.13.0 (Node, Wasm),
// with exactly the params the controller sends by default: { k, colorSpace, attempts, alphaThreshold } from DEFAULT_SETTINGS and
// regions:true + regionMinShare from LOCATE (both read from public/js/app/config.js, not copied).
//
// Known difference from the browser: the app shrinks the photo with createImageBitmap/canvas drawImage (imageSmoothingQuality 'high',
// a browser-chosen filter). Here the shrink is cv.resize with INTER_AREA on the same target size (fitSize formula of prepare.js).
// Both are area-like low-pass filters, so shares and colors should agree to a small tolerance, but pixels are not bit-identical.
// Other differences: Node, not a Worker; no structured-clone of the result; k-means randomness is not seeded (cv.RNG is process-wide,
// so every run differs); that is why each image is run RUNS (5) times and per-run values are kept in results.json.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const zlib = require('node:zlib');
const { pathToFileURL } = require('node:url');

const OPENCV_JS = process.env.OPENCV_JS;
if (!OPENCV_JS || !fs.existsSync(OPENCV_JS)) {
  console.error('Set OPENCV_JS to the vendored opencv.js, e.g. OPENCV_JS=public/vendor/opencv-4.13.0/opencv.js');
  process.exit(1);
}
const ROOT = path.resolve(__dirname, '..', '..');
const EVAL = path.join(ROOT, 'public', 'eval');
const RUNS = 5;
const DELTA_E_LIMIT = 10;      // docs/evaluation.md section 5, T
const THUMB_W = 192;
// --out <file>: write results.json somewhere else (thumbs and overlays still go to public/eval). Default: public/eval/results.json.
const outIdx = process.argv.indexOf('--out');
const OUT_FILE = outIdx > 0 ? path.resolve(process.argv[outIdx + 1]) : path.join(EVAL, 'results.json');
// Hand-written texts (Alex) survive re-runs: names for every image, title/why for the failure images.
const TEXTS = JSON.parse(fs.readFileSync(path.join(__dirname, 'failure-texts.json'), 'utf8'));           // shown at 96 CSS px (2x)

// ---------- PNG (same writer/reader approach as make-eval-set.mjs: 8-bit RGB, filter 0) ----------
function crc32(buf) { let c, crc = ~0; for (let i = 0; i < buf.length; i++) { c = (crc ^ buf[i]) & 0xff; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crc = (crc >>> 8) ^ c; } return ~crc >>> 0; }
function chunk(type, data) { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td)); return Buffer.concat([len, td, crc]); }
function png(rgb, W, H) {
  const raw = Buffer.alloc((W * 3 + 1) * H);
  for (let y = 0; y < H; y++) { raw[y * (W * 3 + 1)] = 0; rgb.copy(raw, y * (W * 3 + 1) + 1, y * W * 3, (y + 1) * W * 3); }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
/** -> { rgb:Buffer (W*H*3), w, h } for the generator's 8-bit RGB filter-0 PNGs. */
function readPng(file) {
  const b = fs.readFileSync(file);
  let o = 8, w = 0, h = 0; const idat = [];
  while (o < b.length) {
    const n = b.readUInt32BE(o), t = b.toString('ascii', o + 4, o + 8), d = b.subarray(o + 8, o + 8 + n);
    if (t === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); if (d[8] !== 8 || d[9] !== 2) throw new Error('need 8-bit RGB PNG: ' + file); }
    if (t === 'IDAT') idat.push(d);
    o += 12 + n;
  }
  const raw = zlib.inflateSync(Buffer.concat(idat)), rgb = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y++) {
    const r0 = y * (w * 3 + 1);
    if (raw[r0] !== 0) throw new Error('unsupported PNG filter ' + raw[r0]);
    raw.copy(rgb, y * w * 3, r0 + 1, r0 + 1 + w * 3);
  }
  return { rgb, w, h };
}

// ---------- color math (copied from tests/eval/make-eval-set.mjs: D65 sRGB -> Lab, CIEDE2000 after Sharma 2005) ----------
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
if (Math.abs(de2000([50, 2.6772, -79.7751], [50, 0, -82.7485]) - 2.0425) > 1e-3) throw new Error('de2000 self-check failed');
const dE = (a, b) => de2000(rgb2lab(a), rgb2lab(b));
const hexOf = (rgb) => '#' + rgb.map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase();
const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
const r4 = (v) => Math.round(v * 1e4) / 1e4;

/** One-to-one matching (docs/evaluation.md 5): pairs by ΔE ascending, take if both unused and ΔE <= T. */
function match(trueColors, palette) {
  const pairs = [];
  trueColors.forEach((t, i) => palette.forEach((p, j) => pairs.push({ i, j, d: dE(t.rgb, p.rgb) })));
  pairs.sort((a, b) => a.d - b.d);
  const usedT = new Set(), usedP = new Set(), matched = [];
  for (const p of pairs) {
    if (p.d > DELTA_E_LIMIT) break;
    if (usedT.has(p.i) || usedP.has(p.j)) continue;
    usedT.add(p.i); usedP.add(p.j); matched.push(p);
  }
  const missed = trueColors.map((_, i) => i).filter((i) => !usedT.has(i));
  return { found: matched.length, missed, matched };
}

// ---------- drawing for overlays ----------
function drawLine(rgb, W, H, x0, y0, x1, y1, color, half) {
  const dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx - dy, x = x0, y = y0;
  for (;;) {
    for (let oy = -half; oy <= half; oy++) for (let ox = -half; ox <= half; ox++) {
      const px = x + ox, py = y + oy;
      if (px >= 0 && py >= 0 && px < W && py < H) { const o = (py * W + px) * 3; rgb[o] = color[0]; rgb[o + 1] = color[1]; rgb[o + 2] = color[2]; }
    }
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x += sx; }
    if (e2 < dx) { err += dx; y += sy; }
  }
}
/** Dark halo then bright core, so the outline reads on any photo. Points are label-map pixels; scale to the full image. */
function drawOutlines(img, regions, lw, lh) {
  const out = Buffer.from(img.rgb), sx = img.w / lw, sy = img.h / lh;
  for (const pass of [{ c: [0, 0, 0], half: 2 }, { c: [255, 255, 255], half: 1 }]) {
    for (const g of regions) {
      const p = g.points; if (!p.length) continue;
      const n = p.length / 2;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        drawLine(out, img.w, img.h, Math.round((p[2 * i] + 0.5) * sx), Math.round((p[2 * i + 1] + 0.5) * sy), Math.round((p[2 * j] + 0.5) * sx), Math.round((p[2 * j + 1] + 0.5) * sy), pass.c, pass.half);
      }
    }
  }
  return out;
}

async function main() {
  const cfg = await import(pathToFileURL(path.join(ROOT, 'public/js/app/config.js')).href);
  const { DEFAULT_SETTINGS: S, LOCATE } = cfg;
  const params = { k: S.k, colorSpace: S.colorSpace, attempts: S.attempts, alphaThreshold: S.alphaThreshold, regions: true, regionMinShare: LOCATE.regionMinShare };
  const maxSide = S.maxSide;
  const truth = JSON.parse(fs.readFileSync(path.join(EVAL, 'truth.json'), 'utf8'));
  console.log('params sent to extractPalette:', JSON.stringify(params), 'maxSide', maxSide, 'runs', RUNS);

  const cv = globalThis.cv;
  globalThis.self = globalThis;
  for (const f of ['public/worker/color-convert.js', 'public/worker/extract-palette.js']) vm.runInThisContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), { filename: f });
  const { extractPalette } = self;

  // Same size rule as public/js/image/prepare.js fitSize()
  const fit = (w, h) => { const s = Math.min(1, maxSide / Math.max(w, h)); return { width: Math.max(1, Math.round(w * s)), height: Math.max(1, Math.round(h * s)) }; };
  function resizeRGBA(rgb, w, h, tw, th) {   // returns Uint8ClampedArray RGBA (tw*th*4)
    const rgba = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) { rgba[i * 4] = rgb[i * 3]; rgba[i * 4 + 1] = rgb[i * 3 + 1]; rgba[i * 4 + 2] = rgb[i * 3 + 2]; rgba[i * 4 + 3] = 255; }
    if (tw === w && th === h) return rgba;
    const mats = []; const track = (m) => (mats.push(m), m);
    try {
      const src = track(cv.matFromArray(h, w, cv.CV_8UC4, rgba)), dst = track(new cv.Mat());
      cv.resize(src, dst, new cv.Size(tw, th), 0, 0, cv.INTER_AREA);
      return new Uint8ClampedArray(dst.data);   // copy out before delete
    } finally { for (const m of mats) if (!m.isDeleted()) m.delete(); }
  }
  function resizeRGB(rgb, w, h, tw, th) {
    const small = resizeRGBA(rgb, w, h, tw, th), out = Buffer.alloc(tw * th * 3);
    for (let i = 0; i < tw * th; i++) { out[i * 3] = small[i * 4]; out[i * 3 + 1] = small[i * 4 + 1]; out[i * 3 + 2] = small[i * 4 + 2]; }
    return out;
  }

  fs.mkdirSync(path.join(EVAL, 'thumbs'), { recursive: true });
  fs.rmSync(path.join(EVAL, 'overlays'), { recursive: true, force: true });
  fs.mkdirSync(path.join(EVAL, 'overlays'), { recursive: true });

  const images = [], internal = [];
  const t0 = Date.now();
  for (const ti of truth.images) {
    const img = readPng(path.join(EVAL, ti.file));
    const { width: sw, height: sh } = fit(img.w, img.h);
    const small = resizeRGBA(img.rgb, img.w, img.h, sw, sh);
    const runs = [];
    for (let r = 0; r < RUNS; r++) {
      const res = extractPalette(new Uint8ClampedArray(small), sw, sh, params);   // fresh copy per run, like cloneImageData
      const m = match(ti.colors, res.colors);
      // nearest palette color to the target (any distance), then its region count (docs/evaluation.md measure 2)
      let ni = 0, nd = Infinity;
      res.colors.forEach((c, i) => { const d = dE(ti.target.rgb, c.rgb); if (d < nd) { nd = d; ni = i; } });
      const count = res.regions[ni].length;
      runs.push({
        found: m.found, missedTrue: m.missed.map((i) => ti.colors[i].name), paletteSize: res.colors.length,
        targetNearestDE: r4(nd), targetWithinLimit: nd <= DELTA_E_LIMIT, count, countError: Math.abs(count - ti.target.areas),
        _res: res, _ni: ni, _match: m,
      });
    }
    const total = ti.colors.length;
    const found = mean(runs.map((r) => r.found)), countMae = mean(runs.map((r) => r.countError));
    const countExactN = mean(runs.map((r) => (r.countError === 0 ? 1 : 0)));
    // Representative run: closest to the image's mean (found, countError); first one wins ties. Shown colors and the overlay come from it.
    let rep = 0, best = Infinity;
    runs.forEach((r, i) => { const d = Math.abs(r.found - found) + Math.abs(r.countError - countMae); if (d < best - 1e-12) { best = d; rep = i; } });
    const R = runs[rep], res = R._res;
    const missedColors = found < total ? Math.max(1, Math.round(total - found)) : 0;
    const status = missedColors > 0 ? (countMae > 0 ? 'missed-and-counts-off' : 'missed') : (countMae > 0 ? 'counts-off' : 'ok');

    // Thumbnail (INTER_AREA to 192 px wide)
    const th = Math.round(img.h * THUMB_W / img.w);
    fs.writeFileSync(path.join(EVAL, 'thumbs', ti.id + '.png'), png(resizeRGB(img.rgb, img.w, img.h, THUMB_W, th), THUMB_W, th));

    const entry = {
      id: ti.id, name: TEXTS.names[ti.id] || ti.title, file: '/eval/' + ti.file, thumb: `/eval/thumbs/${ti.id}.png`, width: img.w, height: img.h, thumbWidth: THUMB_W, thumbHeight: th,
      alt: ti.title,
      trueColors: ti.colors.map((c, i) => ({ name: c.name, hex: hexOf(c.rgb), share: c.share,
        patches: c.name === ti.target.name && c.rgb.join() === ti.target.rgb.join() ? ti.target.areas : null,
        foundInRuns: runs.filter((r) => !r.missedTrue.includes(ti.colors[i].name)).length })),
      appColors: res.colors.map((c, i) => ({ hex: c.hex, share: c.share, areas: res.regions[i].length })),
      found: r4(found), total, foundRuns: runs.map((r) => r.found),
      countMae: r4(countMae), countExactN: r4(countExactN), countedColors: 1,
      target: { name: ti.target.name, hex: hexOf(ti.target.rgb), truePatches: ti.target.areas, appAreasRuns: runs.map((r) => r.count),
        nearestPaletteDE: r4(mean(runs.map((r) => r.targetNearestDE))), nearestWithinLimitRuns: runs.filter((r) => r.targetWithinLimit).length },
      status, missedColors, representativeRun: rep,
      runs: runs.map((r) => ({ found: r.found, missedTrue: r.missedTrue, paletteSize: r.paletteSize, targetNearestDE: r.targetNearestDE, count: r.count, countError: r.countError })),
    };
    images.push(entry);
    internal.push({ ti, img, R, entry });
    console.log(`${ti.id.padEnd(30)} found ${found.toFixed(1)}/${total}  count MAE ${countMae.toFixed(1)} (true ${ti.target.areas}; runs ${entry.target.appAreasRuns.join(',')})  ${status}`);
  }

  // ---- summary: sums over images (countedColors = images: one target color per image, docs/evaluation.md measure 2)
  const sum = (f) => images.reduce((s, e) => s + f(e), 0);
  const trueColors = sum((e) => e.total), foundColors = sum((e) => e.found), countedColors = sum((e) => e.countedColors);
  const countAbsSum = sum((e) => e.countMae * e.countedColors), exactN = sum((e) => e.countExactN);
  const summary = {
    imageCount: images.length, trueColors, foundColors: r4(foundColors), paletteAccuracyPct: r4(100 * foundColors / trueColors),
    countedColors, countMae: r4(countAbsSum / countedColors), countExactN: r4(exactN), countExactPct: r4(100 * exactN / countedColors),
    paletteAccuracyMacroPct: r4(100 * mean(images.map((e) => e.found / e.total))),
    worstImageId: images.slice().sort((a, b) => a.found / a.total - b.found / b.total)[0].id,
    runsPerImage: RUNS,
  };

  // ---- failures (ux-spec 11.3.5): worst palette miss, then worst count miss on a different image
  const palRank = internal.slice().sort((a, b) => (b.entry.total - b.entry.found) - (a.entry.total - a.entry.found)
    || (a.entry.found / a.entry.total) - (b.entry.found / b.entry.total) || b.entry.countMae - a.entry.countMae);
  const palPick = palRank[0];
  const cntPick = internal.filter((x) => x !== palPick).sort((a, b) => b.entry.countMae - a.entry.countMae || (a.entry.found / a.entry.total) - (b.entry.found / b.entry.total))[0];
  const failures = [[palPick, 'palette'], [cntPick, 'count']].map(([x, kind]) => {
    const { ti, img, R, entry } = x, res = R._res;
    const regs = res.regions[R._ni];
    const over = drawOutlines(img, regs, res.labelWidth, res.labelHeight);
    const overlayName = `${ti.id}-app.png`;
    fs.writeFileSync(path.join(EVAL, 'overlays', overlayName), png(over, img.w, img.h));
    const missedNames = [...new Set(entry.runs.flatMap((r) => r.missedTrue))];
    const nearestMissed = R._match.missed.map((i) => {
      let d = Infinity, j = -1; res.colors.forEach((c, q) => { const v = dE(ti.colors[i].rgb, c.rgb); if (v < d) { d = v; j = q; } });
      return `${ti.colors[i].name} (nearest palette ${res.colors[j].hex}, dE ${d.toFixed(1)})`;
    });
    const hand = TEXTS.failures[ti.id];
    if (!hand) console.warn(`\n!!! WARNING: ${kind} failure image ${ti.id} has no hand-written text in tests/eval/failure-texts.json; results.json keeps the MACHINE NOTE. Ask Alex to write title and why, then add them.\n`);
    const spread = (a) => `${Math.min(...a)} to ${Math.max(...a)}`;
    return {
      imageId: ti.id, kind,
      title: hand ? hand.title : kind === 'palette' ? `MACHINE NOTE: missed true colors in ${ti.id}` : `MACHINE NOTE: patch count off in ${ti.id}`,
      rightAnswer: `True colors: ${entry.trueColors.map((c) => `${c.name} ${c.hex} ${Math.round(c.share * 100)}%`).join('; ')}. Target ${ti.target.name}: ${ti.target.areas} patches.`,
      appSaid: `Palette (run ${entry.representativeRun + 1} of ${RUNS}): ${entry.appColors.map((c) => `${c.hex} ${Math.round(c.share * 100)}% ${c.areas} areas`).join('; ')}. Target ${ti.target.name} nearest palette color ${res.colors[R._ni].hex}: ${regs.length} patches.`,
      why: hand ? hand.why : `MACHINE NOTE (Alex rewrites): found ${entry.found} of ${entry.total} on average (per run ${entry.foundRuns.join(', ')}; range ${spread(entry.foundRuns)}). `
        + `Missed in the shown run: ${nearestMissed.length ? nearestMissed.join('; ') : 'none'}. Ever missed in the ${RUNS} runs: ${missedNames.join(', ') || 'none'}. `
        + `Target ${ti.target.name}: nearest palette color dE ${entry.target.nearestPaletteDE} on average (within limit in ${entry.target.nearestWithinLimitRuns} of ${RUNS} runs); `
        + `counted ${entry.target.appAreasRuns.join(', ')} patches in the ${RUNS} runs vs ${ti.target.areas} true (count MAE ${entry.countMae}).`,
      overlayFile: `/eval/overlays/${overlayName}`,
    };
  });

  const out = {
    schema: 1, generatedAt: new Date().toISOString(),
    settings: { k: S.k, space: S.colorSpace, photoSize: maxSide, attempts: S.attempts, alphaThreshold: S.alphaThreshold, regionMinShare: LOCATE.regionMinShare, runsPerImage: RUNS,
      downscale: 'cv.resize INTER_AREA in Node (browser: canvas drawImage, imageSmoothingQuality high)' },
    deltaELimit: DELTA_E_LIMIT,
    notes: { found: 'mean over runsPerImage runs (per-run values in foundRuns/runs); sums and ratios use these means',
      counting: 'count error is measured for one target color per image (docs/evaluation.md measure 2), so countedColors == imageCount and countMae is the mean over images of the per-image mean absolute error',
      appColors: 'palette of the representativeRun (the run closest to the image mean)' },
    summary, images: images.map((e) => e), failures,
  };
  fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
  fs.writeFileSync(OUT_FILE, JSON.stringify(out, null, 2) + '\n');
  console.log(`\nSUMMARY ${JSON.stringify(summary)}`);
  console.log(`FAILURES ${failures.map((f) => f.kind + ':' + f.imageId).join(', ')}  (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
}

globalThis.Module = { onRuntimeInitialized() { setImmediate(() => { main().catch((e) => { console.error('FAIL', e); process.exitCode = 1; }); }); } };
globalThis.cv = require(path.resolve(OPENCV_JS));

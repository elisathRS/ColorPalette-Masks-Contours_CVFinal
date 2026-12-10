// Engine-level specs for protocol v2 "Where this color appears" (docs/00-architecture.md §5.2-5.4). Owner: Forge.
// Real CvClient + real cv.worker.js + real OpenCV.js 4.13.0. No app UI.
// Iris implements the data side in worker/extract-palette.js in parallel. To keep these protocol tests independent of it,
// STUB_IF_MISSING adds a labelMap/regions (nearest-color per pixel, one bbox region per color) ONLY when the real pipeline
// returned none. The test 'real pipeline' runs without any stub and skips (with a reason) until the data side lands.
const { test, expect } = require('@playwright/test');
const E = require('./helpers/engine.cjs');

const PARAMS = { k: 4, colorSpace: 'lab', attempts: 3, alphaThreshold: 128 };
const V1_RESULT_KEYS = ['colors', 'compactness', 'id', 'ms', 'sampled', 'type', 'v'];
const V1_PARAM_KEYS = ['alphaThreshold', 'attempts', 'colorSpace', 'k'];

// Body of the wrapped self.extractPalette(rgba, w, h, p, stage); `real` = Iris's function. Records what it returned.
const STUB_IF_MISSING = `
  var out = real.apply(this, arguments);
  if (!p || p.regions !== true) return out;
  if (!out.labelMap) {
    var n = w * h, lm = new Uint8Array(n), C = out.colors, cnt = C.map(function () { return 0; });
    var bb = C.map(function () { return [w, h, -1, -1]; }), thr = p.alphaThreshold == null ? 128 : p.alphaThreshold;
    for (var i = 0; i < n; i++) {
      if (rgba[i * 4 + 3] < thr) { lm[i] = 255; continue; }
      var best = 0, bd = Infinity;
      for (var c = 0; c < C.length; c++) {
        var dr = rgba[i * 4] - C[c].rgb[0], dg = rgba[i * 4 + 1] - C[c].rgb[1], db = rgba[i * 4 + 2] - C[c].rgb[2];
        var d = dr * dr + dg * dg + db * db; if (d < bd) { bd = d; best = c; }
      }
      lm[i] = best; cnt[best]++;
      var x = i % w, y = (i / w) | 0, b = bb[best];
      if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y;
    }
    var regions = C.map(function (_, c) {
      if (!cnt[c]) return [];
      var b = bb[c];
      return [{ area: cnt[c], share: cnt[c] / out.sampled, bbox: [b[0], b[1], b[2] - b[0] + 1, b[3] - b[1] + 1],
                points: [b[0], b[1], b[2], b[1], b[2], b[3], b[0], b[3]] }];
    });
    out = Object.assign({}, out, { labelWidth: w, labelHeight: h, labelMap: lm, regions: regions });
    self.__stubbed = true;
  }
  self.__lastLabelMap = out.labelMap;
  return out;
`;

/** Capture every raw message between page and worker (both directions) in window.__wire. Call BEFORE page.goto. */
async function spyWire(context) {
  await context.addInitScript(() => {
    window.__wire = [];
    const realPost = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (msg, transfer) {
      window.__wire.push({ dir: 'out', type: msg && msg.type, params: msg && msg.params ? Object.keys(msg.params).sort() : null });
      return realPost.call(this, msg, transfer);
    };
    // Listen from construction, so this listener runs BEFORE CvClient's onmessage (which adds roundTripMs to the data).
    const RealWorker = window.Worker;
    window.Worker = class extends RealWorker {
      constructor(...a) {
        super(...a);
        this.addEventListener('message', (ev) => {
          const m = ev.data || {};
          window.__wire.push({ dir: 'in', type: m.type, keys: Object.keys(m).sort(), labelMapIsBuffer: m.labelMap instanceof ArrayBuffer });
        });
      }
    };
  });
}

async function setup(page, context, { stub = STUB_IF_MISSING, fixture = 'four-colors' } = {}) {
  if (stub) await E.routeExtract(context, stub);
  await spyWire(context);
  const { bytes, meta } = E.loadFixture(fixture);
  const logs = await E.openBlank(page);
  await E.loadImage(page, bytes);
  await E.createClient(page, { readyTimeoutMs: 60_000, extractTimeoutMs: 20_000, pingTimeoutMs: 5_000 });
  await E.waitReady(page);
  return { meta, logs };
}

/** extract() returning plain data (labelMap -> summary computed in the page, so the ArrayBuffer itself is checked there). */
async function extractRegions(page, params) {
  return page.evaluate(async (params) => {
    const { width, height, data } = window.__img;
    try {
      const r = await window.__cv.extract(new ImageData(new Uint8ClampedArray(data), width, height), params);
      const out = { ok: true, keys: Object.keys(r).sort(), colors: r.colors, ms: r.ms, width: r.width, height: r.height, regions: r.regions };
      if (r.labelMap !== undefined) {
        const u8 = new Uint8Array(r.labelMap);
        const counts = {};
        for (const v of u8) counts[v] = (counts[v] || 0) + 1;
        out.labelMap = { isArrayBuffer: r.labelMap instanceof ArrayBuffer, byteLength: r.labelMap.byteLength, counts,
          topLeft: u8[0], bottomRight: u8[u8.length - 1] };
      }
      return out;
    } catch (e) { return { ok: false, code: e.code, message: e.message }; }
  }, params);
}

function workerHandle(page) {
  const ws = page.workers();
  return ws[ws.length - 1];
}

function checkRegionsShape(res) {
  expect(res.regions, 'regions aligned with colors').toHaveLength(res.colors.length);
  for (const list of res.regions) {
    expect(list.length).toBeLessThanOrEqual(12);
    for (let i = 0; i < list.length; i++) {
      const r = list[i];
      expect(Object.keys(r).sort()).toEqual(['area', 'bbox', 'points', 'share']);
      expect(r.bbox).toHaveLength(4);
      expect(r.points.length % 2).toBe(0);
      expect(r.points.length).toBeLessThanOrEqual(400);
      if (i > 0) expect(r.area).toBeLessThanOrEqual(list[i - 1].area);
    }
  }
}

test.describe('engine: protocol v2 regions', () => {
  test.setTimeout(120_000);

  test('regions:true returns labelMap (w*h bytes, transferred) and regions aligned with colors', async ({ page, context }) => {
    const { meta, logs } = await setup(page, context);
    const res = await extractRegions(page, { ...PARAMS, regions: true });
    expect(res.ok, `${res.code} ${res.message} | console: ${logs.join(' | ')}`).toBe(true);
    const stubbed = await workerHandle(page).evaluate(() => !!self.__stubbed);
    test.info().annotations.push({ type: 'data side', description: stubbed ? 'STUBBED (Iris pipeline returned no labelMap)' : 'real pipeline' });

    expect(res.keys).toEqual(['colors', 'compactness', 'height', 'labelMap', 'ms', 'regions', 'roundTripMs', 'sampled', 'width']);
    expect([res.width, res.height]).toEqual([meta.width, meta.height]);
    expect(res.labelMap.isArrayBuffer).toBe(true);
    expect(res.labelMap.byteLength).toBe(res.width * res.height);
    // every byte is a color index or NO_LABEL (255); the fixture is opaque, so no 255 at all
    for (const v of Object.keys(res.labelMap.counts).map(Number)) expect(v).toBeLessThan(res.colors.length);
    // labels agree with shares: four 100x100 blocks -> 10000 pixels per color
    res.colors.forEach((c, i) => expect(Math.abs(res.labelMap.counts[i] / (res.width * res.height) - c.share)).toBeLessThan(0.01));
    expect(res.labelMap.topLeft).not.toBe(res.labelMap.bottomRight);
    checkRegionsShape(res);

    // wire: the worker sent labelMap as an ArrayBuffer and TRANSFERRED it (its copy is detached), heap intact
    const inMsg = (await page.evaluate(() => window.__wire)).filter((m) => m.dir === 'in' && m.type === 'result').pop();
    expect(inMsg.labelMapIsBuffer).toBe(true);
    const w = await workerHandle(page).evaluate(() => ({ detached: self.__lastLabelMap.byteLength === 0, heap: cv.HEAP8.length }));
    expect(w.detached, 'labelMap must be in the transfer list (zero-copy)').toBe(true);
    expect(w.heap).toBeGreaterThan(0);
  });

  test('regions:false (and absent) is byte-for-byte the v1 exchange: same params on the wire, same result fields, same colors', async ({ page, context }) => {
    await setup(page, context);
    const withRegions = await extractRegions(page, { ...PARAMS, regions: true });
    const absent = await extractRegions(page, PARAMS);
    const off = await extractRegions(page, { ...PARAMS, regions: false, regionMinShare: 0.2 });
    for (const r of [absent, off]) {
      expect(r.ok, r.message).toBe(true);
      expect(r.keys).toEqual(['colors', 'compactness', 'ms', 'roundTripMs', 'sampled']);
      expect(r.labelMap).toBeUndefined();
      // flat fixture: sorted by share, ties by hex -> deterministic, and identical to the regions:true colors
      expect(r.colors.map((c) => c.hex)).toEqual(withRegions.colors.map((c) => c.hex));
    }
    const wire = await page.evaluate(() => window.__wire);
    const outs = wire.filter((m) => m.dir === 'out' && m.type === 'extract');
    expect(outs[0].params).toEqual([...V1_PARAM_KEYS, 'regions'].sort());
    expect(outs[1].params).toEqual(V1_PARAM_KEYS);
    expect(outs[2].params, 'regions:false must not send regions/regionMinShare').toEqual(V1_PARAM_KEYS);
    const results = wire.filter((m) => m.dir === 'in' && m.type === 'result');
    expect(results[1].keys).toEqual(V1_RESULT_KEYS);
    expect(results[2].keys).toEqual(V1_RESULT_KEYS);
  });

  test('a labelMap that is a view on the Wasm heap is copied, never transferred (heap survives, next job works)', async ({ page, context }) => {
    // The pipeline "forgets" to copy: it returns mat.data (a view on cv.HEAPU8.buffer). One Mat is kept on purpose.
    await setup(page, context, { stub: `
      var out = real.apply(this, arguments); if (!p.regions) return out;
      var m = self.__heapMat || (self.__heapMat = new cv.Mat(h, w, cv.CV_8U)); var view = m.data; view.fill(0);
      self.__lastLabelMap = view;
      return Object.assign({}, out, { labelWidth: w, labelHeight: h, labelMap: view, regions: out.colors.map(function () { return []; }) });
    ` });
    const res = await extractRegions(page, { ...PARAMS, regions: true });
    expect(res.ok, res.message).toBe(true);
    expect(res.labelMap.byteLength).toBe(200 * 200);
    expect(res.labelMap.counts).toEqual({ 0: 40000 });
    const w = await workerHandle(page).evaluate(() => ({ heap: cv.HEAP8.buffer.byteLength, matLen: self.__heapMat.data.length }));
    expect(w.heap, 'Wasm heap must not be detached').toBeGreaterThan(0);
    expect(w.matLen).toBe(200 * 200);
    const again = await extractRegions(page, PARAMS);
    expect(again.ok, again.message).toBe(true);
    expect(await page.evaluate(() => window.__cv.restarts)).toBe(0);
  });

  test('negative control: without the heap-view copy the same job breaks the engine', async ({ page, context }) => {
    const fs = require('node:fs');
    const path = require('node:path');
    const src = fs.readFileSync(path.join(E.ROOT, 'public/cv.worker.js'), 'utf8');
    const from = "var own = (u8.byteOffset === 0 && u8.buffer.byteLength === u8.length && !isWasmHeap(u8.buffer)) ? u8 : u8.slice();";
    expect(src.includes(from), 'mutation target present in cv.worker.js').toBe(true);
    // Mutant: pass the heap view through, and let reply() transfer its buffer (= the whole Wasm heap).
    await context.route('**/cv.worker.js', (r) => r.fulfill({ status: 200, contentType: 'text/javascript',
      body: src.replace(from, 'var own = u8;') }));
    await setup(page, context, { stub: `
      var out = real.apply(this, arguments); if (!p.regions) return out;
      var m = new cv.Mat(h, w, cv.CV_8U); var view = m.data; view.fill(0);
      return Object.assign({}, out, { labelWidth: w, labelHeight: h, labelMap: view, regions: out.colors.map(function () { return []; }) });
    ` });
    const res = await extractRegions(page, { ...PARAMS, regions: true });
    console.log(`mutant (heap view transferred): ${JSON.stringify(res.ok ? { ok: true, len: res.labelMap && res.labelMap.byteLength } : res)}`);
    // Either postMessage refuses the non-detachable Wasm buffer (worker error -> crash/respawn) or the payload is not w*h bytes.
    expect(res.ok && res.labelMap && res.labelMap.byteLength === 200 * 200).toBe(false);
  });

  test('a pipeline result that breaks the regions contract becomes KMEANS_FAILED, the worker stays up', async ({ page, context }) => {
    await setup(page, context, { stub: `
      var out = real.apply(this, arguments); if (!p.regions) return out;
      return Object.assign({}, out, { labelWidth: w, labelHeight: h, labelMap: new Uint8Array(w * h), regions: [] });
    ` });
    const bad = await extractRegions(page, { ...PARAMS, regions: true });
    expect(bad.ok).toBe(false);
    expect(bad.code).toBe('KMEANS_FAILED');
    expect(bad.message).toMatch(/regions contract/);
    const good = await extractRegions(page, PARAMS);
    expect(good.ok, good.message).toBe(true);
    expect(await page.evaluate(() => window.__cv.restarts)).toBe(0);
  });

  test('bad regions params are BAD_INPUT before anything is sent', async ({ page, context }) => {
    await setup(page, context);
    const a = await extractRegions(page, { ...PARAMS, regions: 'yes' });
    const b = await extractRegions(page, { ...PARAMS, regions: true, regionMinShare: 2 });
    expect([a.code, b.code]).toEqual(['BAD_INPUT', 'BAD_INPUT']);
    const sent = (await page.evaluate(() => window.__wire)).filter((m) => m.dir === 'out' && m.type === 'extract');
    expect(sent).toHaveLength(0);
  });

  test('worker on another protocol version: load fails fast with LOAD_FAILED (no 30 s wait)', async ({ page, context }) => {
    const fs = require('node:fs');
    const path = require('node:path');
    const src = fs.readFileSync(path.join(E.ROOT, 'public/worker/protocol.js'), 'utf8');
    const stale = src.replace('VERSION: 2,', 'VERSION: 1,');
    expect(stale).not.toBe(src);
    await context.route('**/worker/protocol.js', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: stale }));
    await E.openBlank(page);
    await E.createClient(page, { readyTimeoutMs: 60_000 });
    const r = await page.evaluate(async () => {
      const t = performance.now();
      try { await window.__cv.ready(); return { ok: true }; } catch (e) {
        return { ok: false, code: e.code, message: e.message, ms: Math.round(performance.now() - t), status: window.__cv.status };
      }
    });
    console.log(`version mismatch: ${JSON.stringify(r)}`);
    expect(r.ok).toBe(false);
    expect(r.code).toBe('LOAD_FAILED');
    expect(r.message).toMatch(/version mismatch/i);
    expect(r.status).toBe('error');
    expect(r.ms).toBeLessThan(30_000);
  });

  // EXTRACT_MS evidence: worst case for the regions step (every pixel differs -> the most connected components), every knob at max.
  test('worst case 400x400 noise, k=12, attempts=5: regions adds well under the 20 s watchdog (no EXTRACT_MS scaling needed)', async ({ page, context }) => {
    test.setTimeout(240_000);
    await setup(page, context, { stub: null });
    await E.loadNoise(page, 400);
    const P = { k: 12, colorSpace: 'lab', attempts: 5, alphaThreshold: 128 };
    const probe = await extractRegions(page, { ...P, regions: true });
    test.skip(!probe.ok && /pipeline without regions support/.test(probe.message || ''), 'Iris\'s data side not delivered yet');
    expect(probe.ok, `${probe.code} ${probe.message}`).toBe(true);
    const t = { off: [], on: [] };
    for (let i = 0; i < 3; i++) {
      t.off.push((await extractRegions(page, P)).ms);
      t.on.push((await extractRegions(page, { ...P, regions: true, regionMinShare: 0 })).ms);
    }
    const max = (a) => Math.max(...a);
    console.log(`noise 400x400 k=12 attempts=5: worker ms off=${t.off} on(regionMinShare=0)=${t.on}; regions overhead max=${max(t.on) - Math.min(...t.off)} ms`);
    expect(max(t.on), 'regions run must stay far inside the 20 s watchdog').toBeLessThan(5_000);
  });

  test('real pipeline (no stub): regions:true on four-colors and both region fixtures; reports ms with/without regions', async ({ page, context }) => {
    await setup(page, context, { stub: null });
    const probe = await extractRegions(page, { ...PARAMS, regions: true });
    test.skip(!probe.ok && /pipeline without regions support/.test(probe.message || ''),
      'Iris\'s data side (worker/extract-palette.js) does not return labelMap/regions yet');
    expect(probe.ok, `${probe.code} ${probe.message}`).toBe(true);
    expect(probe.labelMap.byteLength).toBe(probe.width * probe.height);
    checkRegionsShape(probe);
    // EXTRACT_MS decision evidence: worker ms with and without regions on the same image
    const t = { off: [], on: [] };
    for (let i = 0; i < 5; i++) {
      t.off.push((await extractRegions(page, PARAMS)).ms);
      t.on.push((await extractRegions(page, { ...PARAMS, regions: true })).ms);
    }
    const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
    console.log(`four-colors 200x200 k=4: worker ms median off=${med(t.off)} on=${med(t.on)} (off ${t.off} | on ${t.on})`);
    for (const fx of ['discs-on-brown', 'discs-with-yellow']) {
      // these fixtures (Iris) ship a .truth.json, not the .json E.loadFixture expects: read the PNG directly
      await E.loadImage(page, Array.from(require('node:fs').readFileSync(require('node:path').join(E.ROOT, 'tests/fixtures', fx + '.png'))));
      const r = await extractRegions(page, { k: 6, colorSpace: 'lab', attempts: 3, alphaThreshold: 128, regions: true });
      expect(r.ok, `${fx}: ${r.code} ${r.message}`).toBe(true);
      expect(r.labelMap.byteLength).toBe(r.width * r.height);
      checkRegionsShape(r);
      console.log(`${fx} ${r.width}x${r.height} k=6 regions: worker ms=${r.ms}, regions per color=${r.regions.map((l) => l.length)}`);
    }
  });
});

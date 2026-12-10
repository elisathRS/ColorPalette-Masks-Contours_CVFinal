// public/cv.worker.js: the OpenCV.js engine. Classic worker (opencv.js is UMD and needs importScripts).
// Owner: Forge. Protocol v2: docs/00-architecture.md §5 (constants in /worker/protocol.js).
// Rules: cv is a thenable, so it is never awaited or used to resolve a Promise, and its runtime hook is never reassigned.
// Module is configured BEFORE importScripts.
// One job at a time: every handler is synchronous, so messages are processed strictly in order.
/* global cv, importScripts */
'use strict';

var T0 = performance.now();
// Hard cap before anything touches the heap: a 4096² RGBA image is already 64 MB of the 128 MB initial heap.
// Same limit as LIMITS.maxPixels in worker/extract-palette.js (both reject with BAD_INPUT). Not a wire constant.
var MAX_PIXELS = 4096 * 4096;
var state = { runtime: false, scripts: false, ready: false, dead: false, jobs: 0 };

// Used only when /worker/protocol.js failed to load (so cv-error still carries the right v). Must equal PROTOCOL.VERSION:
// tests/unit/protocol-parity.test.mjs asserts it.
var WIRE_VERSION_FALLBACK = 2;

function P() { return self.PROTOCOL; }
function version() { return (self.PROTOCOL && self.PROTOCOL.VERSION) || WIRE_VERSION_FALLBACK; }
function post(msg, transfer) { msg.v = version(); self.postMessage(msg, transfer || []); }
function heapBytes() {
  try {
    var c = self.cv;
    // 4.13.0 exposes HEAP8/HEAPU8 on the Module (cv); it does not export wasmMemory.
    if (c && c.HEAP8) return c.HEAP8.length;
    if (c && c.HEAPU8) return c.HEAPU8.length;
  } catch (_) { /* fall through */ }
  return 0;
}

// Emscripten config object (NOT WebAssembly.Module). Must exist before opencv.js runs.
self.Module = {
  onRuntimeInitialized: function () { state.runtime = true; maybeReady(); },
  // abort() means the runtime is unusable (OOM, assertion). Mark dead; the client respawns on OOM.
  onAbort: function (what) {
    state.dead = true;
    if (!state.ready) fail('OpenCV aborted during startup: ' + what); // e.g. Wasm compile blocked by CSP
  },
};
// Async instantiate failures surface as unhandled rejections; before ready they become cv-error (no 30 s wait).
self.addEventListener('unhandledrejection', function (ev) {
  if (!state.ready) fail('OpenCV failed to initialize: ' + (ev.reason && ev.reason.message ? ev.reason.message : ev.reason));
});

function fail(message) {
  if (state.ready || state.failed) return;
  state.failed = true;
  post({ type: 'cv-error', message: String(message) });
}

function maybeReady() {
  if (!state.runtime || !state.scripts || state.ready || state.failed) return;
  try {
    if (typeof cv === 'undefined' || typeof cv.Mat !== 'function' || typeof cv.kmeans !== 'function') {
      return fail('OpenCV runtime initialized but cv.Mat/cv.kmeans are missing');
    }
    // TermCriteria_* exist in 4.13.0 (TERM_CRITERIA_* do not). A zero type would silently break kmeans.
    var tc = (cv.TermCriteria_EPS | 0) + (cv.TermCriteria_MAX_ITER | 0);
    if (!(cv.TermCriteria_EPS > 0) || !(cv.TermCriteria_MAX_ITER > 0) || tc === 0) {
      return fail('TermCriteria_EPS/TermCriteria_MAX_ITER are zero or missing');
    }
    if (typeof self.extractPalette !== 'function') return fail('extract-palette.js did not define self.extractPalette');
  } catch (e) {
    return fail('OpenCV readiness check failed: ' + (e && e.message ? e.message : e));
  }
  state.ready = true;
  post({ type: P().RES.CV_READY, opencv: P().OPENCV_VERSION, loadMs: Math.round(performance.now() - T0) });
}

// --- message handling -------------------------------------------------------------------------------------
function reply(id, extra, transfer) { extra.id = id; post(extra, transfer); }
function replyError(id, code, message) { post({ type: 'error', id: id, code: code, message: String(message) }); }

function isOom(e) {
  if (state.dead) return true;
  if (e && e.code === 'OOM') return true;
  var s = String(e && e.message ? e.message : e);
  return /abort\(|Aborted\(|Cannot enlarge memory|Out of memory|OutOfMemory|Insufficient memory|bad_alloc|Array buffer allocation failed/i.test(s);
}

function plainColors(colors) {
  // Structured-cloneable, no heap views: copy every field into plain numbers/strings.
  return colors.map(function (c) {
    return { rgb: [Number(c.rgb[0]), Number(c.rgb[1]), Number(c.rgb[2])], hex: String(c.hex), share: Number(c.share) };
  });
}

function contractError(message) {
  var e = new Error('regions contract: ' + message);
  e.code = P().ERR.KMEANS_FAILED;
  return e;
}

function isWasmHeap(buf) {
  try {
    var c = self.cv;
    return !!(c && ((c.HEAP8 && c.HEAP8.buffer === buf) || (c.HEAPU8 && c.HEAPU8.buffer === buf)));
  } catch (_) { return false; }
}

/**
 * Turn the pipeline's region output into the v2 wire fields { width, height, labelMap: ArrayBuffer, regions }.
 * Validates the contract (00 §5.3) and copies everything into plain numbers. The returned labelMap ArrayBuffer is exactly
 * width*height bytes and is owned by this message: it is NEVER the Wasm heap (transferring the heap's buffer would detach it
 * and kill the engine), so a heap view or an offset view is copied first.
 * Accepts the pipeline's labelWidth/labelHeight (Iris) or width/height, and labelMap as Uint8Array or ArrayBuffer.
 */
function wireRegions(out, nColors, inW, inH, colors) {
  var R = P().REGIONS;
  var lw = out.labelWidth !== undefined ? out.labelWidth : out.width;
  var lh = out.labelHeight !== undefined ? out.labelHeight : out.height;
  if (out.labelMap === undefined && out.regions === undefined) {
    throw contractError('extract-palette.js returned no labelMap/regions (pipeline without regions support)');
  }
  if (!(Number.isInteger(lw) && lw > 0 && lw <= inW && Number.isInteger(lh) && lh > 0 && lh <= inH)) {
    throw contractError('label size ' + lw + '×' + lh + ' is not a positive size within the input ' + inW + '×' + inH);
  }
  var lm = out.labelMap;
  var u8 = lm instanceof ArrayBuffer ? new Uint8Array(lm) : (lm instanceof Uint8Array ? lm : null);
  if (!u8) throw contractError('labelMap must be a Uint8Array or ArrayBuffer');
  if (u8.length !== lw * lh) throw contractError('labelMap has ' + u8.length + ' bytes, expected ' + (lw * lh));
  var own = (u8.byteOffset === 0 && u8.buffer.byteLength === u8.length && !isWasmHeap(u8.buffer)) ? u8 : u8.slice();
  for (var i = 0; i < own.length; i++) {
    var v = own[i];
    if (v >= nColors && v !== R.NO_LABEL) throw contractError('labelMap[' + i + '] = ' + v + ' is not a color index (< ' + nColors + ') or NO_LABEL');
  }
  var regs = out.regions;
  if (!Array.isArray(regs) || regs.length !== nColors) {
    throw contractError('regions must be an array aligned with colors (' + nColors + '), got ' + (Array.isArray(regs) ? regs.length : typeof regs));
  }
  var fin = function (x) { return typeof x === 'number' && Number.isFinite(x); };
  var isInt = function (x) { return typeof x === 'number' && Number.isInteger(x); };
  var plain = regs.map(function (list, ci) {
    if (!Array.isArray(list) || list.length > R.MAX_PER_COLOR) throw contractError('regions[' + ci + '] must be an array of at most ' + R.MAX_PER_COLOR);
    var prevArea = Infinity, shareSum = 0;
    var res = list.map(function (r, ri) {
      var where = 'regions[' + ci + '][' + ri + ']';
      if (!r || !fin(r.area) || r.area < 0 || !fin(r.share) || r.share < 0 || r.share > 1) throw contractError(where + ' needs finite area >= 0 and share in [0,1]');
      if (r.area > prevArea) throw contractError(where + ' is not sorted by area descending');
      prevArea = r.area;
      shareSum += r.share;
      var b = r.bbox, pts = r.points;
      if (!b || b.length !== 4 || !isInt(b[0]) || !isInt(b[1]) || !isInt(b[2]) || !isInt(b[3])
        || b[0] < 0 || b[1] < 0 || b[2] < 1 || b[3] < 1 || b[0] + b[2] > lw || b[1] + b[3] > lh) {
        throw contractError(where + '.bbox must be integer [x,y,w,h] inside the ' + lw + '×' + lh + ' label map');
      }
      if (r.area > b[2] * b[3]) throw contractError(where + '.area ' + r.area + ' exceeds its bbox');
      // 00 §5.3: [] only with a full-frame bbox; otherwise up to MAX_POINTS (x,y) pairs. The documented minimum of 4 pairs is
      // NOT enforced here on purpose: a degenerate outline of a tiny region must not fail the whole extraction.
      var full = b[0] === 0 && b[1] === 0 && b[2] === lw && b[3] === lh;
      if (!pts || typeof pts.length !== 'number' || pts.length % 2 !== 0 || pts.length > 2 * R.MAX_POINTS
        || (pts.length === 0 && !full)) {
        throw contractError(where + '.points must be [] (full-frame bbox only) or at most ' + R.MAX_POINTS + ' (x,y) pairs');
      }
      var p = new Array(pts.length);
      for (var k = 0; k < pts.length; k++) {
        var lim = k % 2 ? lh : lw;
        if (!isInt(pts[k]) || pts[k] < 0 || pts[k] >= lim) throw contractError(where + '.points[' + k + '] is not an integer inside the label map');
        p[k] = Number(pts[k]);
      }
      return { area: Number(r.area), share: Number(r.share), bbox: [Number(b[0]), Number(b[1]), Number(b[2]), Number(b[3])], points: p };
    });
    // share = area / sampled (same denominator as the color share), so one color's regions never exceed its share.
    if (shareSum > colors[ci].share + 1e-6) throw contractError('regions[' + ci + '] shares add up to ' + shareSum + ' > color share ' + colors[ci].share);
    return res;
  });
  return { width: lw, height: lh, labelMap: own.buffer, regions: plain };
}

/** Validate the v2 optional params. Returns { regions, regionMinShare } or a string (BAD_INPUT message). */
function regionParams(params) {
  var r = params.regions;
  if (r !== undefined && typeof r !== 'boolean') return 'params.regions must be a boolean';
  var s = params.regionMinShare;
  if (s !== undefined && !(typeof s === 'number' && Number.isFinite(s) && s >= 0 && s <= 1)) return 'params.regionMinShare must be a number in [0, 1]';
  return { regions: r === true, regionMinShare: s === undefined ? P().REGIONS.MIN_SHARE : s };
}

function handleExtract(m) {
  var E = P().ERR;
  var w = m.width, h = m.height, buf = m.buffer, params = m.params;
  if (!(Number.isInteger(w) && w > 0 && Number.isInteger(h) && h > 0)) return replyError(m.id, E.BAD_INPUT, 'width/height must be positive integers');
  if (!(buf instanceof ArrayBuffer)) return replyError(m.id, E.BAD_INPUT, 'buffer must be an ArrayBuffer');
  if (w * h > MAX_PIXELS) return replyError(m.id, E.BAD_INPUT, 'image too large: ' + w + '×' + h + ' exceeds ' + MAX_PIXELS + ' pixels (4096×4096); downscale on the main thread first');
  if (buf.byteLength !== w * h * 4) return replyError(m.id, E.BAD_INPUT, 'buffer is ' + buf.byteLength + ' bytes, expected ' + (w * h * 4));
  if (!params || typeof params !== 'object') return replyError(m.id, E.BAD_INPUT, 'params must be an object');
  var rp = regionParams(params);
  if (typeof rp === 'string') return replyError(m.id, E.BAD_INPUT, rp);
  // regions:false sends the pipeline exactly the v1 params, so the result is unchanged.
  var pipelineParams = { k: params.k, colorSpace: params.colorSpace, attempts: params.attempts, alphaThreshold: params.alphaThreshold };
  if (rp.regions) { pipelineParams.regions = true; pipelineParams.regionMinShare = rp.regionMinShare; }

  var t0 = performance.now();
  var sent = {};
  function stage(s) {
    if (sent[s] || P().STAGES.indexOf(s) < 0) return;
    sent[s] = true;
    reply(m.id, { type: 'progress', stage: s });
  }
  stage('received');
  var out, colors, extra = null;
  try {
    out = self.extractPalette(new Uint8ClampedArray(buf), w, h, pipelineParams, stage);
    if (out && Array.isArray(out.colors)) {
      colors = plainColors(out.colors);
      if (rp.regions) extra = wireRegions(out, colors.length, w, h, colors);
    }
  } catch (e) {
    var msg = e && e.message ? e.message : String(e);
    if (isOom(e)) { state.dead = true; return replyError(m.id, E.OOM, msg); }
    var code = e && (e.code === E.BAD_INPUT || e.code === E.KMEANS_FAILED || e.code === E.NOT_READY) ? e.code : E.KMEANS_FAILED;
    return replyError(m.id, code, msg);
  }
  if (!out || !Array.isArray(out.colors)) return replyError(m.id, E.KMEANS_FAILED, 'extractPalette returned no colors');
  stage('done');
  state.jobs++;
  var res = {
    type: 'result', colors: colors, compactness: Number(out.compactness),
    sampled: Number(out.sampled), ms: Math.round(performance.now() - t0),
  };
  if (!extra) return reply(m.id, res);
  res.width = extra.width; res.height = extra.height; res.labelMap = extra.labelMap; res.regions = extra.regions;
  // Zero-copy: labelMap is a JS-owned buffer of exactly width*height bytes (wireRegions guarantees it is not the Wasm heap).
  reply(m.id, res, [extra.labelMap]);
}

self.onmessage = function (ev) {
  var m = ev.data;
  var id = m && typeof m === 'object' ? m.id : undefined;
  if (!self.PROTOCOL) return replyError(id, 'PROTOCOL', 'protocol.js not loaded');
  var R = P().REQ, E = P().ERR;
  if (!m || typeof m !== 'object' || m.v !== P().VERSION) return replyError(id, E.PROTOCOL, 'unsupported protocol version: ' + (m && m.v));
  if (m.type !== R.EXTRACT && m.type !== R.PING && m.type !== R.INFO) return replyError(id, E.PROTOCOL, 'unknown type: ' + m.type);
  if (typeof id !== 'string' || !id) return replyError(id, E.PROTOCOL, 'missing id');

  // Liveness: answer ping even before ready, so the client can tell "slow load" from "hung thread".
  if (m.type === R.PING) return reply(id, { type: 'pong', heapBytes: heapBytes() });
  if (state.dead) return replyError(id, E.OOM, 'engine aborted (out of memory); restart required');
  if (!state.ready) return replyError(id, E.NOT_READY, 'OpenCV is not ready yet');
  if (m.type === R.INFO) {
    var build = '';
    try { build = String(cv.getBuildInformation()); } catch (_) { /* keep empty */ }
    return reply(id, { type: 'info', build: build, heapBytes: heapBytes() });
  }
  handleExtract(m);
};

try {
  importScripts('/vendor/opencv-4.13.0/opencv.js', '/worker/protocol.js', '/worker/color-convert.js', '/worker/extract-palette.js');
  // Only the UMD build that initializes the global Module is supported. A MODULARIZE factory (function) or a
  // Promise/thenable-returning shape would never fire our onRuntimeInitialized: fail now instead of waiting 30 s.
  // Never await or resolve it (thenable trap).
  var shape = typeof self.cv;
  if (shape === 'function' || (self.cv && typeof Promise !== 'undefined' && self.cv instanceof Promise)) {
    fail('unsupported opencv.js build shape (cv is a ' + (shape === 'function' ? 'MODULARIZE factory function' : 'Promise') + ')');
  } else {
    state.scripts = true;
    maybeReady(); // in case the runtime initialized synchronously during importScripts
  }
} catch (e) {
  fail('importScripts failed: ' + (e && e.message ? e.message : e));
}

// public/worker/extract-palette.js — classic worker script (importScripts after opencv.js and color-convert.js).
// Owner: Iris (opencvjs-expert). Contract: docs/handoff-log.md row 4, docs/00-architecture.md §4.2 / §5.3.
//
//   self.extractPalette(rgba, width, height, params, onStage)
//     rgba    Uint8ClampedArray (or Uint8Array / ArrayBuffer), length === width*height*4, RGBA order (not BGR)
//     params  { k = 6, colorSpace = 'lab' | 'rgb', attempts = 3, alphaThreshold = 128,
//               regions = false, regionMinShare = REGIONS.MIN_SHARE (0.005) }
//     onStage optional (stage) => void, called with 'preprocessed' then 'clustering' (between OpenCV calls)
//   -> { colors: [{ rgb:[r,g,b], hex:'#RRGGBB', share }], compactness, sampled }   (plain arrays, share desc)
//      sampled = pixels with alpha >= alphaThreshold; color share = cluster pixel count / sampled.
//   With params.regions === true ("Where this color appears", docs/00-architecture.md §5.3), also:
//     labelMap    fresh Uint8Array(labelWidth*labelHeight), row-major; value i = index into `colors`,
//                 REGIONS.NO_LABEL (255) = pixel below alphaThreshold (not sampled). Never a Wasm heap view.
//     labelWidth, labelHeight   the working resolution (== width/height unless the defensive downscale > 400 px ran)
//     regions     regions.length === colors.length; regions[i] = at most REGIONS.MAX_PER_COLOR (12) entries
//                 { area, share, bbox:[x,y,w,h], points:[x0,y0,x1,y1,...] }, sorted by area descending:
//                 mask(labelMap == i) -> one 3×3 MORPH_RECT opening -> connectedComponentsWithStats (8-connectivity).
//                 area   = pixel count of the connected component on the color's OPENED mask (CC_STAT_AREA,
//                          label-map pixels; not cv.contourArea, which ignores holes)
//                 share  = area / sampled (the same denominator as the color share), so one color's region shares
//                          add up to at most that color's share
//                 kept   = area >= max(9, ceil(regionMinShare * sampled)); the 9 px floor only matters at the image
//                          border (inside the image an opened component always holds a 3×3 square)
//                 bbox   = [x, y, w, h] of the component in label-map pixels
//                 points = approxPolyDP of the component's outer contour, 4..REGIONS.MAX_POINTS (200) (x,y) pairs
//                          (8 <= points.length <= 400); if it simplifies to < 4 vertices (thin edge strips), the
//                          bbox rectangle's 4 corners [x,y, x+w-1,y, x+w-1,y+h-1, x,y+h-1] are used. [] only for a true background frame: bbox is the whole label map
//                          AND (area >= 98 % of it, or the simplified outer contour is the 4 image corners ±2 px).
//                          A region that merely touches all four edges (L-shape, diagonal band) keeps its outline.
//     cv.worker.js (wireRegions) validates this, renames labelWidth/labelHeight to width/height and transfers
//     labelMap.buffer. The REGIONS limits come from self.PROTOCOL.REGIONS (worker/protocol.js, loaded first by
//     cv.worker.js); without it (Node unit tests) the identical fallback below is used.
//   throws Error with .code: 'BAD_INPUT' | 'KMEANS_FAILED' | 'OOM' | 'NOT_READY'
//
// OpenCV.js 4.13.0 facts this relies on (knowledge/opencvjs-expert, verified by running):
//   - cv.Mat has no reshape(): N×3 CV_32F samples are filled with data32F.set(...).
//   - cv.TERM_CRITERIA_* is undefined: use cv.TermCriteria_EPS + cv.TermCriteria_MAX_ITER (asserted non-zero).
//   - C++ exceptions arrive as a number (pointer): cv.exceptionFromPtr(n).msg gives the text.
//   - mat.data* getters return a fresh heap view per access; any allocation may grow the heap and detach
//     older views, so views are read right before use and results are copied out immediately.
// Never awaits or resolves `cv` (it is a thenable).
/* global cv */
(function (root) {
  'use strict';

  const K_MAX = 12;
  // Same values as PROTOCOL.REGIONS in worker/protocol.js. Used only when that file was not loaded (Node unit tests);
  // tests/unit/extract-palette-limits.test.cjs asserts the two stay equal.
  const REGIONS_FALLBACK = Object.freeze({ MIN_SHARE: 0.005, MAX_PER_COLOR: 12, MAX_POINTS: 200, NO_LABEL: 255 });

  /** PROTOCOL.REGIONS if present (validated, so a bad edit fails loudly at load), else the fallback. */
  function regionLimits(R) {
    if (!R) return { limits: REGIONS_FALLBACK, source: 'fallback' };
    const isInt = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
    const ok = typeof R.MIN_SHARE === 'number' && R.MIN_SHARE >= 0 && R.MIN_SHARE <= 1
      && isInt(R.MAX_PER_COLOR, 1, 1000)
      && isInt(R.MAX_POINTS, 4, 100000)          // the bbox fallback outline in simplifyContour has 4 points
      && isInt(R.NO_LABEL, K_MAX, 255);          // a color index is < K_MAX and the labelMap is a Uint8Array
    if (!ok) throw new Error('extract-palette.js: self.PROTOCOL.REGIONS is malformed: ' + JSON.stringify(R));
    return { limits: R, source: 'protocol' };
  }
  const { limits: REGIONS, source: REGIONS_SOURCE } = regionLimits(root.PROTOCOL && root.PROTOCOL.REGIONS);

  const LIMITS = Object.freeze({
    maxSide: 400, maxPixels: 4096 * 4096, kMin: 2, kMax: K_MAX, attemptsMin: 1, attemptsMax: 5,
    maxIter: 20, epsilon: 1.0,
    maxRegionsPerColor: REGIONS.MAX_PER_COLOR, maxRegionPoints: REGIONS.MAX_POINTS,
    minRegionPx: 9, // pipeline floor, not a wire constant (see header)
  });
  const DEFAULTS = Object.freeze({ k: 6, colorSpace: 'lab', attempts: 3, alphaThreshold: 128, regions: false, regionMinShare: REGIONS.MIN_SHARE });
  const NO_LABEL = REGIONS.NO_LABEL; // labelMap value for pixels excluded by alphaThreshold
  const OOM_RE = /Cannot enlarge memory|Aborted\(|abort\(|bad_alloc|Insufficient memory|out of memory|Array buffer allocation failed/i;

  function codedError(code, message, cause) {
    const e = new Error(message);
    e.code = code;
    if (cause !== undefined) e.cause = cause;
    return e;
  }
  const badInput = (msg) => codedError('BAD_INPUT', msg);

  /** Text of anything OpenCV.js / Emscripten may throw (numbers are C++ exception pointers). */
  function describeThrown(e) {
    if (typeof e === 'number') {
      try {
        const x = cv.exceptionFromPtr(e);
        if (x && x.msg) return String(x.msg);
      } catch (_) { /* heap may be unusable; fall through */ }
      return 'OpenCV exception (ptr ' + e + ')';
    }
    if (e && typeof e.message === 'string') return e.message;
    return String(e);
  }

  /** Map any thrown value to an Error with a protocol code. Errors that already have a code pass through. */
  function classify(e) {
    if (e instanceof Error && typeof e.code === 'string') return e;
    const msg = describeThrown(e);
    // Emscripten aborts are WebAssembly.RuntimeError("Aborted(...)"); after one, the module is unusable.
    const isWasmFault = typeof WebAssembly !== 'undefined' && e instanceof WebAssembly.RuntimeError;
    if (isWasmFault || OOM_RE.test(msg)) return codedError('OOM', msg, e);
    return codedError('KMEANS_FAILED', msg, e);
  }

  function intParam(value, name, def, lo, hi) {
    if (value === undefined || value === null) return def;
    if (typeof value !== 'number' || !Number.isFinite(value)) throw badInput(name + ' must be a finite number');
    const r = Math.round(value);
    return r < lo ? lo : r > hi ? hi : r;
  }

  function parseParams(params) {
    if (params === undefined || params === null) params = {};
    if (typeof params !== 'object') throw badInput('params must be an object');
    const colorSpace = params.colorSpace === undefined || params.colorSpace === null ? DEFAULTS.colorSpace : params.colorSpace;
    if (colorSpace !== 'lab' && colorSpace !== 'rgb') throw badInput("colorSpace must be 'lab' or 'rgb'");
    const regions = params.regions === undefined || params.regions === null ? DEFAULTS.regions : params.regions;
    if (typeof regions !== 'boolean') throw badInput('regions must be a boolean');
    let regionMinShare = DEFAULTS.regionMinShare;
    if (params.regionMinShare !== undefined && params.regionMinShare !== null) {
      regionMinShare = params.regionMinShare;
      if (typeof regionMinShare !== 'number' || !Number.isFinite(regionMinShare)) throw badInput('regionMinShare must be a finite number');
      regionMinShare = regionMinShare < 0 ? 0 : regionMinShare > 1 ? 1 : regionMinShare;
    }
    return {
      regions,
      regionMinShare,
      k: intParam(params.k, 'k', DEFAULTS.k, LIMITS.kMin, LIMITS.kMax),
      attempts: intParam(params.attempts, 'attempts', DEFAULTS.attempts, LIMITS.attemptsMin, LIMITS.attemptsMax),
      alphaThreshold: intParam(params.alphaThreshold, 'alphaThreshold', DEFAULTS.alphaThreshold, 0, 255),
      colorSpace,
    };
  }

  function checkPixels(rgba, width, height) {
    if (!Number.isInteger(width) || !Number.isInteger(height)) throw badInput('width and height must be integers');
    if (width <= 0 || height <= 0) throw badInput('empty image (' + width + '×' + height + ')');
    // Hard cap before any Mat allocation: a 4096² RGBA Mat is already 64 MB of the 128 MB initial heap.
    if (width * height > LIMITS.maxPixels) {
      throw badInput('image too large: ' + width + '×' + height + ' exceeds ' + LIMITS.maxPixels + ' pixels (4096×4096); downscale on the main thread first');
    }
    let px = rgba;
    if (px instanceof ArrayBuffer) px = new Uint8Array(px);
    if (!ArrayBuffer.isView(px) || px.BYTES_PER_ELEMENT !== 1) throw badInput('pixels must be a Uint8ClampedArray (RGBA)');
    const expected = width * height * 4;
    if (px.length !== expected) {
      throw badInput('size mismatch: got ' + px.length + ' bytes, expected ' + expected + ' for ' + width + '×' + height + ' RGBA');
    }
    return px;
  }

  function safeStage(onStage, stage) {
    if (typeof onStage !== 'function') return;
    try { onStage(stage); } catch (_) { /* progress is best-effort */ }
  }

  /** Delete a Mat/MatVector, never throwing (used in finally blocks). */
  function del(m) {
    try { if (m && !m.isDeleted()) m.delete(); } catch (_) { /* never mask the original error */ }
  }

  /**
   * approxPolyDP with a growing epsilon until the outer contour has ≤ maxPts vertices.
   * Starts at min(0.5 % of the perimeter, MAX_START_EPS) and doubles each round only while the 200-point cap is exceeded.
   * Returns a plain [x0,y0,x1,y1,...].
   * The cap matters: approxPolyDP keeps every contour point within eps of the polygon, and the old max(1, 0.5 %·perimeter)
   * turned a 45 px disc into a 16-gon whose chords cut up to 1.0 label px (3–4 CSS px on screen) inside the arc (Sable's review).
   */
  const MAX_START_EPS = 0.75; // label px
  function simplifyContour(cnt, maxPts) {
    const perimeter = cv.arcLength(cnt, true);
    let eps = Math.min(perimeter * 0.005, MAX_START_EPS) || MAX_START_EPS; // `||`: never 0 (doubling 0 stays 0)
    for (let round = 0; round < 24; round++) {
      const approx = new cv.Mat();
      try {
        cv.approxPolyDP(cnt, approx, eps, true);
        if (approx.rows <= maxPts) return Array.from(approx.data32S); // copy out before delete
      } finally { del(approx); }
      eps *= 2;
    }
    // Unreachable in practice (eps ends far beyond the perimeter); keep the contract anyway.
    const bb = cv.boundingRect(cnt);
    return bboxOutline(bb.x, bb.y, bb.width, bb.height);
  }

  /** The 4 corners of a bbox as a closed outline [x0,y0,...] (inclusive pixel coordinates, like findContours). */
  function bboxOutline(bx, by, bw, bh) {
    const x1 = bx + bw - 1, y1 = by + bh - 1;
    return [bx, by, x1, by, x1, y1, bx, y1];
  }

  /**
   * Outer outline of one connected component, as a plain [x0,y0,...] in worked-resolution coordinates.
   * The component is copied into a (bw+2)×(bh+2) mask with a 1-px zero border, and findContours gets the offset back.
   */
  function componentOutline(compLabels, w, id, bx, by, bw, bh) {
    const pw = bw + 2, ph = bh + 2;
    const buf = new Uint8Array(pw * ph);
    for (let y = 0; y < bh; y++) {
      const row = (by + y) * w + bx, o = (y + 1) * pw + 1;
      for (let x = 0; x < bw; x++) if (compLabels[row + x] === id) buf[o + x] = 255;
    }
    let m = null, contours = null, hierarchy = null; // allocated inside try: an OOM on a later allocation still frees m
    try {
      m = new cv.Mat(ph, pw, cv.CV_8UC1);
      contours = new cv.MatVector();
      hierarchy = new cv.Mat();
      m.data.set(buf); // fresh view taken after the last allocation
      cv.findContours(m, contours, hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE, new cv.Point(bx - 1, by - 1));
      // One 8-connected component has exactly one outer border; pick the longest in case of surprises.
      let best = -1, bestRows = -1;
      const n = contours.size();
      for (let j = 0; j < n; j++) {
        const c = contours.get(j); // a new Mat wrapper: must be deleted
        try { if (c.rows > bestRows) { bestRows = c.rows; best = j; } } finally { del(c); }
      }
      if (best < 0) return bboxOutline(bx, by, bw, bh); // not expected (component is non-empty); never return a non-polygon
      const cnt = contours.get(best);
      let pts;
      try { pts = simplifyContour(cnt, LIMITS.maxRegionPoints); } finally { del(cnt); }
      // Thin edge components (e.g. a 10×2 strip, Forge stress run) simplify to 2–3 vertices, which is not a polygon.
      // Use the bbox rectangle instead, so every outline has at least 4 vertices.
      return pts.length < 8 ? bboxOutline(bx, by, bw, bh) : pts;
    } finally { del(m); del(contours); del(hierarchy); }
  }

  const FRAME_AREA_RATIO = 0.98; // a component covering ≥ 98 % of the label map is the background frame
  const FRAME_CORNER_TOL = 2;    // px: a simplified outer contour within 2 px of the 4 image corners is the frame

  /** True when a flat [x0,y0,...] outline is the label map's rectangle: 4 vertices, one near each image corner. */
  function isImageRectangle(points, w, h) {
    if (points.length !== 8) return false;
    const corners = [[0, 0], [w - 1, 0], [w - 1, h - 1], [0, h - 1]];
    const hit = [false, false, false, false];
    for (let i = 0; i < 8; i += 2) {
      const j = corners.findIndex(([cx, cy]) => Math.abs(points[i] - cx) <= FRAME_CORNER_TOL && Math.abs(points[i + 1] - cy) <= FRAME_CORNER_TOL);
      if (j < 0 || hit[j]) return false;
      hit[j] = true;
    }
    return true;
  }

  /**
   * "Where this color appears" (docs/color-rules.md): per palette color, mask → one 3×3 MORPH_RECT open →
   * connectedComponentsWithStats (8-conn) → keep components ≥ minPx (top 12 by area) → outline per kept component.
   * All Mats are freed here (inner try/finally) or by `track`.
   */
  function computeRegions(labelMap, w, h, nColors, minShare, sampled, track) {
    const total = w * h;
    const minPx = Math.max(LIMITS.minRegionPx, Math.ceil(minShare * sampled));
    const kernel = track(cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(3, 3)));
    const mask = track(new cv.Mat(h, w, cv.CV_8UC1));
    const opened = track(new cv.Mat());
    const ccLabels = track(new cv.Mat());
    const stats = track(new cv.Mat());
    const centroids = track(new cv.Mat());
    const buf = new Uint8Array(total);
    const out = [];
    for (let ci = 0; ci < nColors; ci++) {
      for (let i = 0; i < total; i++) buf[i] = labelMap[i] === ci ? 255 : 0;
      mask.data.set(buf); // fresh view, no allocation since it was taken
      cv.morphologyEx(mask, opened, cv.MORPH_OPEN, kernel, new cv.Point(-1, -1), 1,
        cv.BORDER_CONSTANT, cv.morphologyDefaultBorderValue()); // default border value: edge regions are not eroded
      const nLabels = cv.connectedComponentsWithStats(opened, ccLabels, stats, centroids, 8, cv.CV_32S);
      const st = stats.data32S.slice(); // nLabels × 5: LEFT, TOP, WIDTH, HEIGHT, AREA; row 0 = background
      const found = [];
      for (let id = 1; id < nLabels; id++) {
        const o = id * 5, area = st[o + cv.CC_STAT_AREA];
        if (area >= minPx) found.push({ id, area, bbox: [st[o + cv.CC_STAT_LEFT], st[o + cv.CC_STAT_TOP], st[o + cv.CC_STAT_WIDTH], st[o + cv.CC_STAT_HEIGHT]] });
      }
      found.sort((a, b) => (b.area - a.area) || (a.id - b.id)); // ties: raster order of the component
      found.length = Math.min(found.length, LIMITS.maxRegionsPerColor);
      const regs = [];
      if (found.length) {
        const comp = ccLabels.data32S.slice(); // copy before the next OpenCV call
        for (const f of found) {
          const [bx, by, bw, bh] = f.bbox;
          // Skip the outline only for a true background frame, not for any region that merely touches all four edges
          // (an L-shape or diagonal band keeps its outline).
          const spansImage = bx === 0 && by === 0 && bw === w && bh === h;
          let points;
          if (spansImage && f.area >= FRAME_AREA_RATIO * total) points = [];
          else {
            points = componentOutline(comp, w, f.id, bx, by, bw, bh);
            if (spansImage && isImageRectangle(points, w, h)) points = []; // e.g. background around objects (holes)
          }
          regs.push({ area: f.area, share: f.area / sampled, bbox: f.bbox, points });
        }
      }
      out.push(regs);
    }
    return out;
  }

  function extractPalette(rgba, width, height, params, onStage) {
    const px = checkPixels(rgba, width, height);
    const p = parseParams(params);
    if (typeof cv === 'undefined' || typeof cv.Mat !== 'function') throw codedError('NOT_READY', 'OpenCV is not ready');
    const termType = cv.TermCriteria_EPS + cv.TermCriteria_MAX_ITER;
    if (!termType) throw codedError('KMEANS_FAILED', 'cv.TermCriteria_EPS/MAX_ITER missing in this opencv.js build');
    const useLab = p.colorSpace === 'lab';

    const mats = [];
    const track = (m) => (mats.push(m), m);
    // Fill result.labelMap/labelWidth/labelHeight/regions. lab = per-kept-pixel raw labels (JS copy) or null
    // (all kept pixels are color 0); remap = raw label -> sorted color index.
    const addRegions = (result, w, h, keep, lab, remap) => {
      const total = w * h;
      const labelMap = new Uint8Array(total).fill(NO_LABEL);
      for (let i = 0, o = 0; i < total; i++) if (keep[i]) labelMap[i] = remap[lab ? lab[o++] : 0];
      result.labelMap = labelMap;
      result.labelWidth = w;
      result.labelHeight = h;
      result.regions = computeRegions(labelMap, w, h, result.colors.length, p.regionMinShare, result.sampled, track);
    };
    try {
      // 1) RGBA pixels -> CV_8UC4. matFromImageData only reads {data, width, height}, so no ImageData needed.
      let src = track(cv.matFromImageData({ data: px, width, height }));

      // 2) Defensive downscale (the main thread should already have done this).
      const longSide = Math.max(width, height);
      if (longSide > LIMITS.maxSide) {
        const s = LIMITS.maxSide / longSide;
        const small = track(new cv.Mat());
        cv.resize(src, small, new cv.Size(Math.max(1, Math.round(width * s)), Math.max(1, Math.round(height * s))), 0, 0, cv.INTER_AREA);
        src = small;
      }
      if (!src.isContinuous()) throw codedError('KMEANS_FAILED', 'expected a continuous RGBA Mat');
      const P = src.rows * src.cols;

      // 3) Alpha mask (copied into JS, so it cannot go stale).
      const keep = new Uint8Array(P);
      let n = 0;
      {
        const a = src.data; // fresh view, no OpenCV call until the loop ends
        for (let i = 0, j = 3; i < P; i++, j += 4) if (a[j] >= p.alphaThreshold) { keep[i] = 1; n++; }
      }
      if (n === 0) throw badInput('all pixels are transparent (alpha < ' + p.alphaThreshold + ')');

      // 4) RGBA -> RGB (8-bit), optionally -> float CIE Lab (L 0..100, a/b ~ ±127).
      //    Float Lab, not 8-bit Lab: 8-bit stores L*255/100 but a+128, so Euclidean distance would weigh L 2.55×.
      const rgb = track(new cv.Mat());
      cv.cvtColor(src, rgb, cv.COLOR_RGBA2RGB);
      let space = rgb;
      if (useLab) {
        const rgbF = track(new cv.Mat());
        rgb.convertTo(rgbF, cv.CV_32FC3, 1 / 255, 0);
        space = track(new cv.Mat());
        cv.cvtColor(rgbF, space, cv.COLOR_RGB2Lab);
      }
      if (!space.isContinuous()) throw codedError('KMEANS_FAILED', 'expected a continuous color Mat');

      // 5) N×3 CV_32F samples (no Mat.reshape in 4.13.0). Pack kept pixels in JS if some were dropped.
      let packed = null;
      if (n !== P) {
        packed = new Float32Array(n * 3);
        const v = useLab ? space.data32F : space.data; // fresh view, read before the next allocation
        for (let i = 0, o = 0; i < P; i++) {
          if (!keep[i]) continue;
          const b = i * 3;
          packed[o++] = v[b]; packed[o++] = v[b + 1]; packed[o++] = v[b + 2];
        }
      }
      const samples = track(new cv.Mat(n, 3, cv.CV_32F));
      // Views are taken after the allocation above (it may have grown the heap).
      samples.data32F.set(packed || (useLab ? space.data32F : space.data));
      safeStage(onStage, 'preprocessed');

      // A single usable pixel: cv.kmeans reads a 1-row Mat as `cols` 1-D samples (kmeans.cpp:
      // N = rows > 1 ? rows : cols), so it would cluster 3 scalars. The answer is the pixel itself.
      if (n === 1) {
        const v = useLab ? space.data32F : space.data;
        let i = 0; while (!keep[i]) i++;
        const x = v[i * 3], y = v[i * 3 + 1], z = v[i * 3 + 2];
        safeStage(onStage, 'clustering');
        const triplet = useLab
          ? root.lab8ToRgb(x * 255 / 100, y + 128, z + 128)
          : [root.clamp255(x), root.clamp255(y), root.clamp255(z)];
        const res1 = { colors: [{ rgb: triplet, hex: root.rgbToHex(triplet), share: 1 }], compactness: 0, sampled: 1 };
        if (p.regions) addRegions(res1, src.cols, src.rows, keep, null, [0]);
        return res1;
      }

      // 6) k-means++ with EPS + MAX_ITER.
      const kEff = Math.min(p.k, n);
      const labels = track(new cv.Mat());
      const centers = track(new cv.Mat());
      const criteria = new cv.TermCriteria(termType, LIMITS.maxIter, LIMITS.epsilon);
      safeStage(onStage, 'clustering');
      const compactness = cv.kmeans(samples, kEff, labels, criteria, p.attempts, cv.KMEANS_PP_CENTERS, centers);

      // 7) Copy results out of the Wasm heap before any further OpenCV call.
      const lab = labels.data32S.slice();
      const c = Array.from(centers.data32F);
      if (lab.length !== n || c.length !== kEff * 3) {
        throw codedError('KMEANS_FAILED', 'unexpected kmeans output: ' + lab.length + ' labels, ' + c.length + ' center values');
      }

      const counts = new Array(kEff).fill(0);
      for (let i = 0; i < n; i++) counts[lab[i]]++;
      // Centers that round to the same HEX are the same swatch (k > distinct colors splits a flat
      // color into several clusters): merge them by summing counts. Different HEX stays separate,
      // even when ΔE is tiny (near-duplicates are a UI hint, never merged silently).
      const byHex = new Map();
      const rawHex = new Array(kEff).fill(null); // raw label -> HEX (for the labelMap remap)
      for (let i = 0; i < kEff; i++) {
        if (!counts[i]) continue; // empty cluster (fewer distinct colors than k)
        const x = c[i * 3], y = c[i * 3 + 1], z = c[i * 3 + 2];
        const triplet = useLab
          ? root.lab8ToRgb(x * 255 / 100, y + 128, z + 128) // float Lab -> OpenCV 8-bit scaling -> RGB
          : [root.clamp255(x), root.clamp255(y), root.clamp255(z)];
        const hex = root.rgbToHex(triplet);
        rawHex[i] = hex;
        const prev = byHex.get(hex);
        if (prev) prev.count += counts[i];
        else byHex.set(hex, { rgb: triplet, hex, count: counts[i] });
      }
      const colors = [];
      for (const v of byHex.values()) colors.push({ rgb: v.rgb, hex: v.hex, share: v.count / n });
      colors.sort((u, w) => (w.share - u.share) || (u.hex < w.hex ? -1 : u.hex > w.hex ? 1 : 0));
      const result = { colors, compactness: Number(compactness), sampled: n };
      if (p.regions) {
        // raw k-means label -> index in the sorted (HEX-merged) colors array
        const remap = new Array(kEff).fill(NO_LABEL);
        const hexIndex = new Map(colors.map((col, i) => [col.hex, i]));
        for (let i = 0; i < kEff; i++) if (rawHex[i]) remap[i] = hexIndex.get(rawHex[i]);
        addRegions(result, src.cols, src.rows, keep, lab, remap);
      }
      return result;
    } catch (e) {
      throw classify(e);
    } finally {
      for (const m of mats) {
        try { if (!m.isDeleted()) m.delete(); } catch (_) { /* never mask the original error */ }
      }
    }
  }

  extractPalette.LIMITS = LIMITS;
  extractPalette.DEFAULTS = DEFAULTS;
  extractPalette.REGIONS = REGIONS;
  extractPalette.REGIONS_SOURCE = REGIONS_SOURCE; // 'protocol' in the worker, 'fallback' without worker/protocol.js
  root.extractPalette = extractPalette;
})(typeof self !== 'undefined' ? self : globalThis);

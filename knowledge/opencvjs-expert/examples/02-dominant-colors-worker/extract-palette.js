// Classic script loaded by cv.worker.js via importScripts. Requires `cv` to be ready.
/* global cv */
function rgbToHex(rgb) { return '#' + rgb.map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase(); }

// Convert one 8-bit Lab triplet (OpenCV scaling: L*255/100, a+128, b+128) back to RGB using OpenCV itself.
function lab8ToRgb(L, a, b) {
  const lab = new cv.Mat(1, 1, cv.CV_8UC3), rgb = new cv.Mat();
  try {
    lab.data.set([L, a, b].map((v) => Math.max(0, Math.min(255, Math.round(v)))));
    cv.cvtColor(lab, rgb, cv.COLOR_Lab2RGB);
    return Array.from(rgb.data.slice(0, 3));
  } finally { lab.delete(); rgb.delete(); }
}

function extractPalette(imageData, { k = 6, colorSpace = 'lab', maxSide = 200, attempts = 3 } = {}) {
  const t0 = performance.now();
  const mats = [];
  const track = (m) => (mats.push(m), m);
  try {
    const rgba = track(cv.matFromImageData(imageData));                 // CV_8UC4, RGBA order
    let src = rgba;
    const scale = Math.min(1, maxSide / Math.max(rgba.cols, rgba.rows));
    if (scale < 1) {                                                    // guard: shrink with INTER_AREA
      src = track(new cv.Mat());
      cv.resize(rgba, src, new cv.Size(Math.round(rgba.cols * scale), Math.round(rgba.rows * scale)), 0, 0, cv.INTER_AREA);
    }
    const rgb = track(new cv.Mat());
    cv.cvtColor(src, rgb, cv.COLOR_RGBA2RGB);
    let space = rgb;
    if (colorSpace === 'lab') { space = track(new cv.Mat()); cv.cvtColor(rgb, space, cv.COLOR_RGB2Lab); }
    // N x 3 CV_32F samples. NOTE: cv.Mat has no reshape() in OpenCV.js 4.13.0, so build the
    // Mx3 float matrix directly: Float32Array.set() copies (and converts) the continuous 8-bit data.
    if (!space.isContinuous()) throw new Error('expected a continuous Mat');
    const n = space.rows * space.cols;
    const samples = track(new cv.Mat(n, 3, cv.CV_32F));
    samples.data32F.set(space.data);                                    // kmeans needs float

    const type = cv.TermCriteria_EPS + cv.TermCriteria_MAX_ITER;         // NOT cv.TERM_CRITERIA_* (undefined in 4.13.0)
    if (!type) throw new Error('TermCriteria constants missing');
    const criteria = new cv.TermCriteria(type, 20, 1.0);
    const labels = track(new cv.Mat()), centers = track(new cv.Mat());
    const kk = Math.max(2, Math.min(12, k));
    const compactness = cv.kmeans(samples, kk, labels, criteria, attempts, cv.KMEANS_PP_CENTERS, centers);

    // Copy results out of the Wasm heap BEFORE any other OpenCV call / delete.
    const lab = Array.from(labels.data32S);
    const c = Array.from(centers.data32F);
    const counts = new Array(kk).fill(0);
    for (const l of lab) counts[l]++;
    const colors = [];
    for (let i = 0; i < kk; i++) {
      if (!counts[i]) continue;                                         // empty cluster
      const [x, y, z] = c.slice(i * 3, i * 3 + 3);
      const rgbTriplet = colorSpace === 'lab' ? lab8ToRgb(x, y, z) : [x, y, z].map((v) => Math.max(0, Math.min(255, Math.round(v))));
      colors.push({ rgb: rgbTriplet, hex: rgbToHex(rgbTriplet), share: counts[i] / lab.length });
    }
    colors.sort((p, q) => q.share - p.share);
    return { colors, compactness, sampled: lab.length, ms: Math.round(performance.now() - t0) };
  } finally {
    for (const m of mats) if (!m.isDeleted()) m.delete();
  }
}
self.extractPalette = extractPalette;

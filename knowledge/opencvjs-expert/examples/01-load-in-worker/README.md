# Example 01: load opencv.js 4.13.0 in a classic Web Worker and detect readiness

**What good looks like:** `self.Module.onRuntimeInitialized` is defined *before* `importScripts`, so readiness is reported exactly once.
`cv` is never awaited, `importScripts` failures are reported, and the worker reports the constants the pipeline depends on.

Files: `cv.worker.js` (the pattern), `index.html` (main side with a 30 s timeout), `verify.mjs` (runs it in Chromium).

Docs: `../../docs/01-loading-opencv-js.md`, `../../docs/06-kmeans-and-termcriteria.md`.

Run: `node verify.mjs` (needs `public/vendor/opencv-4.13.0/opencv.js` or `OPENCV_JS=/path/to/opencv.js`).

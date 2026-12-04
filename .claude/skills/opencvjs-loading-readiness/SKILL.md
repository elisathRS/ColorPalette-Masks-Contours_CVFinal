---
name: opencvjs-loading-readiness
description: "Loading opencv.js 4.13.0 in a classic Web Worker and detecting readiness safely (Module.onRuntimeInitialized, the thenable trap, timeouts, build info). Use when touching cv.worker.js, the OpenCV URL, the cv-ready/cv-error messages, or any code that waits for cv."
---

# OpenCV.js loading and readiness (skill S2)

Source of truth: `docs/01-opencvjs-api-and-loading.md` §2–§3.

## Facts about the pinned build
- File: `public/vendor/opencv-4.13.0/opencv.js` (10,964,323 bytes). The 8 MB wasm is **embedded as base64** (`SINGLE_FILE=1`), so there is no separate `.wasm`.
- UMD wrapper: in a classic worker, `importScripts()` defines `self.cv`. It is **not** an ES module, so module workers can't load it.
- `cv(Module)` returns an **old Emscripten thenable**, not a Promise. Its `then` returns the Module itself.
- A global `Module` defined before loading is the one that gets initialized.
- Build: `USE_PTHREADS=0`, no SIMD, imgcodecs disabled. `cv.getBuildInformation()` works once ready.

## Rules
1. In `cv.worker.js`, define `self.Module = { onRuntimeInitialized() { postMessage({v:1,type:'cv-ready',opencv:'4.13.0',loadMs}) } }` **before** `importScripts(...)`.
2. Wrap `importScripts` in try/catch and post `{v:1,type:'cv-error',message}` on failure.
3. **Never** `await cv`, `return cv` from an async function, or `resolve(cv)`. This can loop forever and freeze the tab. Resolve with `undefined`.
4. **Never** assign `cv.onRuntimeInitialized` after the script ran (it replaces OpenCV's own hook). Use `cv.then(fn)` if you must, and don't return `cv` from `fn`.
5. Ready means `typeof cv.Mat === 'function'`.
6. The main side (`js/compute/cv-client.js`) waits **30 s** for `cv-ready`, then shows an error with Retry.
7. Load OpenCV **only in the worker**, never on the main thread too (that would compile the 8 MB wasm twice).

## Grep guard (CI / review)
`grep -rnE "await cv\b|resolve\(cv\)|cv\.onRuntimeInitialized *=" public/` must return nothing.

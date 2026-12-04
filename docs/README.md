# Color Palette Extractor: research docs

Computer Vision final project. The app runs **100% in the browser**:

1. The user **uploads a photo** or **takes one with the webcam**.
2. **OpenCV.js** (OpenCV 4.13.0 compiled to **WebAssembly**) downsamples the image and runs
   **k-means clustering** (`cv.kmeans`) on its pixels, optionally in CIE Lab space.
3. The cluster centers become a **color palette** (RGB + HEX + share of the image), sorted by dominance.
4. Every palette is saved in a **library in IndexedDB** that survives page refreshes.
5. The site is a **static deploy on Netlify**, with no server code.

These docs are the shared context for the team of agents that will build the app. Each file covers one topic,
is self-contained, and cites its sources. Where something is an inference or was not verified by running it,
the doc says so.

## Index

| # | File | Answers |
|---|---|---|
| 00 | [00-architecture.md](00-architecture.md) | **Start here.** Layers, suggested file layout, flow of one palette extraction, main ⇄ worker message protocol, team checklist (definition of done). Summarizes and links 01–05 |
| – | [expert-roster.md](expert-roster.md) | The agent team: 11 roles (orchestrator, meta, OpenCV.js, WebAssembly, IndexedDB, Sable UI, Wren UX, frontend, color science, QA, Netlify), one-line jobs, shared-skills matrix, phases |
| 01 | [01-opencvjs-api-and-loading.md](01-opencvjs-api-and-loading.md) | Which OpenCV.js functions (imread / matFromImageData, cvtColor, resize, **kmeans**), their exact signatures and data shapes, how to load `opencv.js` and know when it is ready, a reference extraction pipeline |
| 02 | [02-webassembly-memory-and-workers.md](02-webassembly-memory-and-workers.md) | Why Wasm makes OpenCV.js fast, linear memory, **why every `cv.Mat` must be `delete()`d**, running the heavy work in a **Web Worker** with a watchdog |
| 03 | [03-indexeddb-storage.md](03-indexeddb-storage.md) | IndexedDB schema for palettes (RGB + HEX), settings and history, **versions/upgrades**, **transactions**, **storage limits**, persistence, eviction |
| 04 | [04-netlify-deployment.md](04-netlify-deployment.md) | Serving opencv.js and its wasm on Netlify: **file size, MIME types, caching headers**, `_headers` / `netlify.toml`, deploy checklist |
| 05 | [05-troubleshooting-hangs-devtools.md](05-troubleshooting-hangs-devtools.md) | Why the app can **hang** (stuck worker, blocked DB upgrade, memory) and how a user fixes it in **Chrome DevTools** (Application → IndexedDB, Storage, **Clear site data**) |

## Architecture at a glance

Full version: [00-architecture.md](00-architecture.md).

```
┌──────────────────────── Browser tab (https://<site>.netlify.app) ────────────────────────┐
│ Main thread (UI)                                    Classic Web Worker: cv.worker.js      │
│  • <input type=file> / getUserMedia → 1 frame       • self.Module = {onRuntimeInitialized}│
│  • createImageBitmap + canvas → downscale ≤400px    • importScripts(opencv-4.13.0/opencv.js)
│  • postMessage(ImageData.buffer, [transfer]) ─────▶ • matFromImageData → resize → RGBA2RGB │
│  • watchdog timeout → terminate() + respawn         │   → (RGB2Lab) → N×3 CV_32F samples   │
│  • render swatches (HEX/RGB, share)       ◀──────── │   → cv.kmeans(K, PP_CENTERS)         │
│  • IndexedDB "palette-extractor" v1                 • delete() every Mat in finally       │
│      palettes · thumbnails · settings · history                                           │
└───────────────────────────────────────────────────────────────────────────────────────────┘
          static files from Netlify CDN: index.html, app.js, cv.worker.js,
          /vendor/opencv-4.13.0/opencv.js (10.96 MB, wasm embedded, cached immutable)
```

## Key findings and decisions (read these first)

1. **Use OpenCV 4.13.0 `opencv.js`, self-hosted under a versioned path** (`/vendor/opencv-4.13.0/opencv.js`).
   It is a **single 10,964,323-byte file with the 8 MB wasm embedded as base64**, so there is no separate `.wasm`
   and no `application/wasm` requirement. Cache it `public, max-age=31536000, immutable`. → 01, 04
2. The hosted build is **single-threaded, no SIMD** (`USE_PTHREADS=0`, `Parallel framework: none`) and has
   **imgcodecs disabled**. The browser decodes images; **downsampling to ~200 px is the main speed lever**.
   No COOP/COEP headers are needed. → 01, 02, 04
3. **Readiness**: define `Module.onRuntimeInitialized` *before* loading. In 4.13.0 `cv` is **not a Promise** but an
   old Emscripten *thenable*. **Never `await cv` or resolve a Promise with it** (hang risk), and never
   overwrite `cv.onRuntimeInitialized` after load. → 01 §3, 05
4. **k-means input** must be **N×3 `CV_32F`**. Labels come back `CV_32S` (`data32S`), centers K×3 `CV_32F` (`data32F`).
   Use `cv.TermCriteria_EPS + cv.TermCriteria_MAX_ITER`. **`cv.TERM_CRITERIA_*` is absent from the 4.13.0 binary.**
   Flags: `cv.KMEANS_PP_CENTERS`. → 01 §4.5
5. **OpenCV.js channel order is RGBA**, not BGR as in native OpenCV. 8-bit Lab is scaled
   (`L*255/100`, `a+128`, `b+128`). → 01
6. **Every `cv.Mat` / `MatVector` must be `delete()`d** (Wasm heap: 128 MB initial, 1 GB max, invisible to the JS GC).
   Copy results out of `mat.data*` immediately, because heap growth detaches old views. → 02
7. **All OpenCV work happens in one long-lived classic Web Worker**, with a per-job timeout that terminates and
   respawns it. In the worker use `cv.matFromImageData`; `cv.imread` needs the DOM. → 02
8. **IndexedDB `palette-extractor` v1** with `palettes` (keyPath `id`, indexes `createdAt`/`favorite`/`tags`),
   `thumbnails` (Blob), `settings` (keyPath `key`), `history` (autoIncrement). Handle **`blocked`**,
   **`versionchange` → `db.close()`**, `VersionError`, `QuotaExceededError`. Never await non-IDB work inside a
   transaction. → 03
9. Chrome allows an origin up to **60% of disk**. Data is best-effort unless `navigator.storage.persist()` is granted.
   Incognito data is lost when the session ends. Offer JSON export. → 03
10. **Every wait in the UI needs a timeout and an error state.** Recovery for users: reload, close other tabs,
    Application → IndexedDB → *Delete database*, or Application → Storage → *Clear site data*. → 05

## Verification status

| Claim | How verified |
|---|---|
| opencv.js 4.13.0 size, single-file, embedded wasm size, UMD/worker branch, `Module.then` thenable, `Symbol.dispose` | Downloaded the official file and inspected it statically (2026-12-04) |
| Exported names (`kmeans`, `TermCriteria_EPS`, `KMEANS_PP_CENTERS`, `COLOR_RGB2Lab`…), missing `TERM_CRITERIA_*`, build flags | String scan of the decoded wasm and its embedded `getBuildInformation()` text |
| kmeans signature, flags, data requirements; Lab formulas; memory link flags; imread implementation | OpenCV source at tag `4.13.0` (`core.hpp`, `colors.markdown`, `CMakeLists.txt`, `helpers.js`) |
| OpenCV.js tutorial content | Doc sources at tag `4.13.0`. The rendered docs.opencv.org pages are behind a Cloudflare challenge for automated clients, so the identical Markdown sources were read instead |
| WebAssembly / Workers / IndexedDB / quotas | webassembly.org and MDN pages (fetched 2026-12-04) |
| DevTools steps | developer.chrome.com DevTools pages (fetched 2026-12-04) |
| Netlify headers, caching, deploys | docs.netlify.com pages (fetched 2026-12-04) |
| **Verified by execution later** | `knowledge/*/examples/` run the official opencv.js 4.13.0 in Chromium and Node (k-means fixture, Lab, heap, CSP), IndexedDB, workers, webcam and headers. See `knowledge/_verify/RESULTS.md`. They corrected three claims here: no `Mat.reshape` in 4.13.0, `favorite` must be `0\|1`, and the opencv.js worker needs `'unsafe-eval'` in its CSP |
| **Still not verified** | Netlify's handling of the 11 MB file and its compression on a live deploy. Run `knowledge/netlify-deploy-engineer/examples/03-post-deploy-check/check-deploy.mjs` on the first deploy |

## Conventions for the agent team

- Pin versions in names and records: `opencv: '4.13.0'` in palette `params`, `/vendor/opencv-4.13.0/` path.
- Color output format: `{ rgb: [r,g,b] (0–255 ints), hex: '#RRGGBB' (uppercase), share: 0–1 }`, sorted by `share` descending.
- Default settings: `k = 6` (range 2–12), `colorSpace = 'lab'`, `maxSide = 200` (≤ 400), `attempts = 3`, `KMEANS_PP_CENTERS`.
- Bump `DB_VERSION` only with a new `case` in the fall-through migration `switch`; never edit an old case.
- Any new heavy computation goes into the worker; any new wait gets a timeout.

## Primary sources

- OpenCV.js 4.13.0 docs: https://docs.opencv.org/4.13.0/d5/d10/tutorial_js_root.html, including *Using OpenCV.js*
  (`d0/d84/tutorial_js_usage.html`), *Build OpenCV.js* (`d4/da1/tutorial_js_setup.html`), and the GUI, Core and Image
  Processing tutorials. Doc sources: https://github.com/opencv/opencv/tree/4.13.0/doc/js_tutorials
- WebAssembly: https://webassembly.org/ · MDN https://developer.mozilla.org/en-US/docs/WebAssembly (Concepts,
  Loading and running, `instantiateStreaming`, `Memory`)
- Web Workers: https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Using_web_workers ·
  Transferable objects
- IndexedDB: https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API · *Using IndexedDB* ·
  *Storage quotas and eviction criteria* · `StorageManager.estimate()` / `persist()`
- Chrome DevTools: https://developer.chrome.com/docs/devtools/storage/indexeddb ·
  https://developer.chrome.com/docs/devtools/application · Fix memory problems
- Netlify: https://docs.netlify.com/routing/headers/ · https://docs.netlify.com/platform/caching/ ·
  https://docs.netlify.com/deploy/create-deploys/

# Agent knowledge

Each agent in `.claude/agents/` has its own folder here. Every agent file has a **Before you answer** section: read everything in your folder first and
prefer it over memory.

```
knowledge/
├── <agent-id>/
│   ├── docs/       reference notes taken from the official documentation, each with its source link
│   └── examples/   2–3 small, correct worked examples; each has a README and, where it can run, a verify.mjs
└── _verify/        shared test harness (pinned Playwright 1.63.0) + run-all.mjs + RESULTS.md
```

| Agent | Persona | Main sources | Examples |
|---|---|---|---|
| `opencvjs-expert` | Iris | docs.opencv.org 4.13.0 (loading, `cv.Mat`/`delete()`, image loading, color conversion, resize, `cv.kmeans`, TermCriteria, dominant colors) | load in worker · dominant colors in a worker (heap flat) · Mat basics in Node |
| `webassembly-expert` | Forge | webassembly.org, MDN (modules, memory, streaming instantiation, workers, `application/wasm`) | memory.grow detaches buffers · streaming vs wrong MIME · watchdog + transfer |
| `indexeddb-expert` | Ledger | MDN (open, upgrades, versions, transactions, stores, indexes, Blobs, quotas, `blocked`) + Chrome DevTools IndexedDB | migrate/save/list with Blobs · two tabs blocked/versionchange · transaction lifetime |
| `color-science-expert` | Alex | OpenCV color conversions, WCAG 2.2, CSS Color 4 | HEX + contrast · Lab vs `cv.cvtColor` + ΔE2000 + D65/D50 · palette post-processing |
| `frontend-engineer` | Loom | MDN (modules, createImageBitmap, OffscreenCanvas, drag & drop, getUserMedia, toBlob, Clipboard, dialog) | file → ImageData · store + timeouts · webcam with a fake device |
| `qa-test-engineer` | Vera | playwright.dev, Chrome DevTools memory, MDN long tasks | Playwright Test suite · long-task budget · quota via CDP |
| `netlify-deploy-engineer` | Harbor | Netlify headers/caching/deploys, MDN CSP / Permissions-Policy / Cache-Control / nosniff | `_headers` checked · opencv.js under CSP · post-deploy check |
| `ui-designer-apple-liquid-glass` | Sable | Apple HIG (materials, color, dark mode, typography, layout, buttons, motion) + MDN CSS | glass toolbar legibility · swatch component |
| `ux-designer-apple-hig` | Wren | Apple HIG (feedback, loading, alerts, writing, undo, sheets, onboarding, privacy, accessibility) + WCAG 2.2 | state inventory (linted) · delete with Undo |
| `orchestrator` | Atlas | Claude Code docs (subagents, agent teams, memory) | parallel plan linter · handoff routing |
| `meta-agent` | Quill | Claude Code docs (subagents, skills, memory) | agent template validated · skill wiring check |

## Run the examples
```bash
cd knowledge/_verify && npm install
```
```bash
OPENCV_JS=/path/to/opencv.js node knowledge/_verify/run-all.mjs
```
OpenCV examples need the official `opencv.js` 4.13.0, either in `public/vendor/opencv-4.13.0/opencv.js` or at the path in `OPENCV_JS`. Without it they print
SKIP. Results go to `_verify/RESULTS.md`. A single example: `cd knowledge/<agent>/examples/<example> && node verify.mjs`.

## What running the examples changed
Running the code disproved or sharpened several claims in `docs/` and the skills. All were fixed everywhere they appeared:
1. `cv.Mat` has **no `reshape()`** in OpenCV.js 4.13.0. Build N×3 `CV_32F` samples with `new cv.Mat(n, 3, cv.CV_32F)` + `data32F.set(...)`.
2. opencv.js 4.13.0 calls **`new Function`** (embind), so with only `'wasm-unsafe-eval'` it never becomes ready. The page CSP stays eval-free, and
   `/cv.worker.js` alone gets `script-src 'self' 'unsafe-eval'`.
3. **Booleans aren't IndexedDB keys**: a `favorite: true/false` index stays empty. Store `0|1`.
4. A fall-through migration `switch` runs every later case. Add a case only together with the `DB_VERSION` bump, or use a bounded loop.
5. A transaction that already committed throws **`InvalidStateError`** ("has finished"), not `TransactionInactiveError`.
6. OpenCV **linearizes sRGB** before Lab. An 8-bit Lab round trip loses up to 7 levels at the gamut edge, so convert centers in float. OpenCV Lab is
   D65 while CSS `lab()` is D50, so send HEX to CSS.
7. The CDP quota override is enforced on writes, but `navigator.storage.estimate()` doesn't show it.
8. Headless-shell Chromium rejects `getUserMedia` with `NotSupportedError`; the fake camera needs full Chromium.
9. `_headers` needs rules for `/` itself, not only `/index.html`.

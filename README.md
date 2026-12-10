# Quilt Color Picker: fabric colors from a photo

Helps a quilter pick the fabric colors, and how much of each, from a phone photo.

*Formerly "Color Palette Extractor".*

**Live site:** https://colorpalette-masks-contours.netlify.app/

Upload a photo, or take one with your webcam, and get its main colors as a palette: RGB, HEX and the share of the image each color covers. Palettes are saved in a library that survives a page refresh.

**Show in photo** (new in version 2) shows where a color sits in the photo. Choose it on a swatch: the rest of the photo dims, each area of that color gets an outline and a number (1 is the largest), and a status line such as "3 areas · 19% of the photo" tells you how much of the photo those areas cover.

This is version 2 of https://github.com/elisathRS/ColorPaletteExtractor_CVFinal, which has the palette only.

Everything runs in the browser. The k-means clustering, the masks and the contours all use OpenCV.js 4.13.0 (OpenCV compiled to WebAssembly) inside a Web Worker. There is no server, no account, no API key and no build step.

**Who it's for.** Quilters and other fabric crafters who have a photo of a quilt, a fabric, a room or a landscape and want to know which fabric colors to buy, how much of each, and where each one sits. The app shows the share of the photo each color covers and where it sits and how many patches it forms. It does not calculate yardage. You need only a recent web browser (tested in Chromium, the engine behind Chrome and Edge; other browsers are unverified): there is no account to make and nothing to install.

## 1. What it does

1. **Photo or webcam.** Choose a file (or drag one in), or capture one frame from the camera.
2. The image is shrunk to about 200 to 400 px on its longest side.
3. OpenCV.js runs k-means on the pixels inside a Web Worker, so the page stays responsive.
4. You get a palette: swatches with RGB, HEX and the share of the image.
5. **Show in photo.** Choose it on a swatch to see where that color sits: the rest of the photo dims, and each area of that color gets an outline and a number (1 is the largest). The label map and the outlines stay in memory for this analysis only.
6. Save it to the library. IndexedDB keeps it in this browser after a refresh. The library stores the palette, not the masks.

**Privacy.** Images and palettes never leave the device. The site has no analytics, no third-party scripts and no fonts or CDNs from other origins. Links on the Resources page open other sites only when you click them.

**Browser support.** The tested target is Chromium (end-to-end tests run in Chromium through Playwright). The app needs Web Workers, WebAssembly, IndexedDB and `getUserMedia`. The owner confirmed on the live site (version 1) that the library works in Safari with "Prevent cross-site tracking" on (the default), after a storage hardening (log rows 218–244 and 279). Version 2 on phones is being checked by the owner. Firefox is *unverified*. The camera needs HTTPS or `http://localhost`.

### Computer-vision techniques

The course asks for at least three computer-vision techniques from at least two groups, each doing real work in the app. This app uses three. The How it works page (`/how-it-works.html`) lists the three techniques. The lab and group numbers follow the course mapping recorded in `docs/handoff-log.md` row 293.

| Technique | Course lab | Group | What it does in the app | OpenCV.js calls | Where it lives |
|---|---|---|---|---|---|
| k-means color segmentation | Lab 03 | A | Converts the resized photo from RGB to float CIE Lab (the default; Settings "Simple" clusters in RGB instead), then groups its pixels into k clusters. Gives the main colors (HEX, RGB and share) and a label for every sampled pixel (pixels with alpha under 128 get none). The label map is what Show in photo uses. | `cv.matFromImageData`, `cv.resize` (INTER_AREA, only above 400 px), `Mat.convertTo`, `cv.cvtColor` (RGBA2RGB, RGB2Lab), `cv.kmeans` (KMEANS_PP_CENTERS, `cv.TermCriteria_EPS + cv.TermCriteria_MAX_ITER`) | `public/worker/extract-palette.js` `extractPalette()` (matFromImageData, resize, convertTo, cvtColor, kmeans). Lab→RGB of the centers: `public/worker/color-convert.js` `lab8ToRgb()` (uses cvtColor Lab2RGB). |
| Masks and morphology | Labs 01–02 | A | For each palette color, a binary mask of its pixels, opened with a 3×3 kernel. The opening removes specks and 1–2 px wide lines. Each connected area is then measured: pixel area (the component pixel count), share of the photo and bounding box. Areas are sorted largest first. Areas under 0.5 % of the sampled pixels (never under 9 px) are dropped. The dim overlay is drawn from the label map, so the pixels of that color stay bright and the rest of the photo dims. | `cv.getStructuringElement` (MORPH_RECT 3×3), `cv.morphologyEx` (MORPH_OPEN), `cv.connectedComponentsWithStats` (8-connectivity) | `public/worker/extract-palette.js` `computeRegions()` (getStructuringElement, morphologyEx, connectedComponentsWithStats). |
| Contours and shape measurement | Lab 05 | B | Traces the outer border of each kept area (RETR_EXTERNAL) and simplifies it to the outline polygon (at most 200 points) drawn on the photo. `arcLength` (the perimeter) sets the simplification tolerance. The contour gives each area's shape. Its area and bounding box come from the components in the row above. | `cv.findContours` (RETR_EXTERNAL, CHAIN_APPROX_SIMPLE), `cv.arcLength`, `cv.approxPolyDP` | `public/worker/extract-palette.js` `componentOutline()` (findContours) and `simplifyContour()` (arcLength, approxPolyDP). |

All three techniques run in the Web Worker, which `public/cv.worker.js` loads with `importScripts`. The main thread never calls `cv.*`. `public/js/image/regions.js` turns the worker's label map and outlines into overlay pixels, outline paths and number positions, and `public/js/ui/locate-view.js` draws them.

**Evaluation.** The test set, the scores and two failure cases are on the How it works page (`/how-it-works.html#how-well`) and in `docs/evaluation.md`.

Limits of Show in photo:

- Areas under 0.5 % of the sampled pixels (never under 9 px) are not counted or outlined. Their color shows "Plus small scattered spots" when those spots leave 1 % or more of the photo.
- The engine keeps up to 12 areas per color. The photo outlines and numbers the 9 largest; when there are more, the status text says "Outlining the 9 largest".
- A region that is the whole background frame is counted and numbered, but it has no outline.
- Area is the pixel count of the connected component, not the contour's polygon area, because the polygon ignores holes.
- The label map and the outlines live in memory for the current analysis only. The per-color mask images are deleted in the worker. The library stores the palette, not the masks.
- Every `cv.Mat` and `cv.MatVector` is deleted in a `try/finally`. The leak tests in `tests/e2e/leak.spec.cjs` (50 UI runs) and `tests/e2e/engine.spec.cjs` (300 engine runs, with and without Show in photo) assert zero engine heap growth, and a heap-frontier probe catches small leaks.

## 2. Run locally

```bash
npm install                        # dev tools only (tests, static server). The site itself has no build step.
npx http-server public -p 8080     # same as: npm run serve (caching off)
```

Open http://localhost:8080. Do not open the HTML files with `file://`, because workers and IndexedDB need http.

`http-server` does not apply `public/_headers`. The CSP and cache headers are therefore not active locally. Check them on the deployed site (section 4).

To run locally with the headers applied, use `npm run serve:test`. It starts `tests/server.mjs` on port 8090, applies `public/_headers` (unlike `http-server`) and returns 404 for unknown paths, with no SPA fallback. Playwright starts this server automatically.

## 3. Tests

```bash
npm run test:unit                  # unit tests: node tests/run-unit.mjs runs node --test on tests/unit/*.test.{mjs,cjs}. OPENCV_JS defaults to the vendored opencv.js
npx playwright test --trace off    # end-to-end tests in Chromium, on the serve:test server (headers applied). Two projects: `chromium` and `webcam` (fake camera). Chromium is pre-installed: do not run `playwright install`.
npm test                           # runs unit and then end-to-end
```

Rerun the verified knowledge examples (results go to `knowledge/_verify/RESULTS.md`):

```bash
cd knowledge/_verify && npm install && cd ../..
OPENCV_JS=public/vendor/opencv-4.13.0/opencv.js node knowledge/_verify/run-all.mjs
```

## 4. Deploy to Netlify

The site is the static folder `public/`. `netlify.toml` already sets `publish = "public"` and has no build command. Pick one of these three ways.

**A. Connect the GitHub repo (recommended, continuous deploy)**

When Netlify asks, authorize its GitHub app for this repository (or for all repositories on your account).

1. In Netlify, choose **Add new site → Import an existing project → GitHub**, then pick `https://github.com/elisathRS/ColorPalette-Masks-Contours_CVFinal`.
2. Production branch: `main`.
3. Build command: leave it **empty**. Publish directory: `public`. Netlify reads this from `netlify.toml`, so confirm it shows `public`.
4. Deploy. From then on, every push to `main` deploys.

**B. Netlify CLI**

```bash
npx netlify-cli login
npx netlify-cli deploy --dir=public          # draft deploy with a preview URL
npx netlify-cli deploy --dir=public --prod   # production deploy
```

If the folder is not linked to a site yet, the CLI asks you to create or link one.

**C. Drag and drop**

Drag the `public/` folder onto Netlify Drop. This site is not connected to the repo, so later pushes to `main` do not update it.

**Verify after each deploy** (replace `SITE` with your site name; needs Node 18+):

```bash
node knowledge/netlify-deploy-engineer/examples/03-post-deploy-check/check-deploy.mjs https://colorpalette-masks-contours.netlify.app
```

This script is for a real deploy only. Against a local server it fails 2 of its 11 checks, because the local server sends different cache headers.

Expect `DEPLOY OK`. Then, in the browser:

- Open the site. The engine status reaches **Ready**.
- Reload the page. In DevTools → Network, `opencv.js` shows `(disk cache)` or `(memory cache)`.
- Click the camera option, allow access, and check that the preview appears (HTTPS only).
- Extract a palette, choose **Show in photo** on a swatch, and check that the photo dims, the areas are outlined and numbered, and the status line appears (for example "3 areas · 14% of the photo").
- The Console shows **one expected message**: a CSP `connect-src` violation from the worker for `fetch(data:…)`. OpenCV tries that fetch first, then decodes its embedded WebAssembly itself, so `cv-ready` still arrives. Do not add `connect-src data:` to silence it.

**Upgrading OpenCV.js.** Never overwrite a file under an immutable path. Add a new versioned folder instead:

1. Add `public/vendor/opencv-X.Y.Z/opencv.js` (the official build) and a README with its source URL, version, byte size and sha256, like the 4.13.0 one.
2. In `public/cv.worker.js`, change the `importScripts` path `/vendor/opencv-4.13.0/opencv.js` to the new path.
3. In `public/_headers`, add a `/vendor/opencv-X.Y.Z/*` rule with `Cache-Control: public, max-age=31536000, immutable`. You can remove the 4.13.0 rule once nothing refers to it.
4. The post-deploy script hard-codes the 4.13.0 path. Update its `OPENCV` constant and run it with `OPENCV_BYTES=<new size>`.
5. Confirm `cv-ready` still arrives with the CSP on. Update `docs/04-netlify-deployment.md`.

## 5. Project layout, security and recovery

```
.
├── netlify.toml                 publish = "public", no build command
├── package.json                 dev tools only (tests, static server)
├── playwright.config.cjs
├── CLAUDE.md                    project rules for the agent team
├── public/                      the deployed site
│   ├── index.html               app shell
│   ├── how-it-works.html        plain-language guide and recovery steps
│   ├── resources.html           links (open only on click)
│   ├── _headers                 security headers and caching
│   ├── cv.worker.js             classic worker that loads OpenCV.js
│   ├── css/  js/               styles, UI, controller, image input, storage
│   ├── worker/                  k-means pipeline with regions (masks, contours), color conversion, protocol
│   ├── samples/                 two generated sample images
│   └── vendor/opencv-4.13.0/    pinned opencv.js (immutable)
├── tests/                       unit/ (node --test), e2e/ (Playwright), fixtures/
├── docs/                        architecture and topic docs 00-05, handoff-log.md
├── knowledge/                   per-agent notes and verified examples (_verify/)
└── .claude/                     agents and skills for the team
```

**Security headers** (in `public/_headers`):

- **Pages** (`/`, `/index.html` and the other HTML pages): a strict CSP with no `eval`. It is same-origin only, with `frame-ancestors 'none'`.
- **`/cv.worker.js` only**: `default-src 'none'; script-src 'self' 'unsafe-eval'`. OpenCV.js 4.13.0 calls `new Function`, so the worker needs this. The page stays eval-free.
- **Everywhere** (`/*`, no CSP here): `Permissions-Policy: camera=(self), microphone=(), geolocation=()`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`.
- **Caching**: `/vendor/opencv-4.13.0/*` is immutable for a year. The app shell and the worker revalidate on every load.
- There is no SPA catch-all rewrite (a wrong OpenCV path is a real 404) and no COOP/COEP headers (single-threaded build).

**How to recover.** Open the app and click the **Repair** button (wrench icon at the top). It can restart the engine, export the library to a file, or reset the library. Export before you reset: a reset deletes every saved palette in this browser. The steps are also on `/how-it-works.html`. For developers, see `docs/05-troubleshooting-hangs-devtools.md`.

## 6. How the team was built: the orchestrator's summary

This project was built by a team of Claude Code agents, coordinated by the orchestrator **Atlas**. Each agent owns one layer, hands work back through the orchestrator, and goes through peer review before acceptance. The rules are in `CLAUDE.md`, the roles in `docs/expert-roster.md`, and every task, hand-off, review verdict and decision is logged in `docs/handoff-log.md` (rows 1–313 at the time of writing).

**How it ran.** The owner gave the build request to Atlas. Atlas ran in the main Claude Code session (as the owner asked) and launched each expert as its own subagent with the Agent tool, several in parallel whenever their inputs were ready. Experts never talked to each other directly: each one returned a hand-off report (Summary · Files · Tests · Interfaces · Risks · Next) to Atlas, and Atlas passed files and summaries to the next expert in a task card.

### Who did what

| Agent | Persona | Model | What they built | Reviewed by |
|---|---|---|---|---|
| `orchestrator` | Atlas | opus | Plan, worker-internal contract, task cards, decisions, acceptance, the hand-off log, local proof run, merge to `main` | – |
| `opencvjs-expert` | Iris | opus | OpenCV.js k-means pipeline: `public/worker/extract-palette.js`, `color-convert.js`, its unit test, `docs/01` §5.1 | Alex (color), Forge (memory) |
| `webassembly-expert` | Forge | opus | `public/cv.worker.js`, `js/compute/cv-client.js` (watchdog, restart), both `protocol.js` files | Iris |
| `indexeddb-expert` | Ledger | sonnet | `public/js/storage/*`: schema v1, repos, quota, export/import, reset | Vera |
| `color-science-expert` | Alex | sonnet | `js/color/format.js` (HEX, Lab, contrast, color names), the four-color test fixture, `docs/color-rules.md` | Loom |
| `ux-designer-apple-hig` | Wren | sonnet | `docs/ux-spec.md`: flows, every state, copy, accessibility, Repair and Reset app data | Sable |
| `ui-designer-apple-liquid-glass` | Sable | sonnet | `public/css/app.css` (Liquid Glass on chrome only), `docs/ui-spec.md` | Wren |
| `frontend-engineer` | Loom | sonnet | `index.html`, `how-it-works.html`, `resources.html`, `js/main.js`, `js/app/*`, `js/image/*`, `js/ui/*`; later the Reset app data button and the course-guide link | Wren, Sable |
| `qa-test-engineer` | Vera | sonnet | Playwright and unit tests (k-means fixture, persistence, two-tab upgrade, leak, protocol parity, a11y, Reset app data), test server, samples | Forge |
| `netlify-deploy-engineer` | Harbor | haiku | Vendored OpenCV.js 4.13.0, `netlify.toml`, `public/_headers`, this README | Forge, Vera |
| `meta-agent` | Quill | sonnet | Audited all 11 agents and 23 skills after release (clear descriptions, right tools, `claude plugin validate` passes) and fixed stale test paths (log rows 114–122) | Vera |

### Where work was handed over

1. **Design (parallel):** Wren ∥ Sable ∥ Alex. Wren and Sable reviewed each other's specs (two rounds each).
2. **Engine (parallel):** Iris ∥ Forge ∥ Ledger ∥ Harbor ∥ Vera, all working to the contract Atlas fixed first (log row 4). Cross-reviews: Alex and Forge → Iris, Iris → Forge, Vera → Ledger, Forge → Harbor.
3. **App:** Atlas passed the accepted specs, CSS, engine and storage to Loom (row 32). Wren and Sable reviewed Loom's app in two rounds.
4. **Tests:** Vera built the full end-to-end suite on the assembled app. Forge reviewed it, found blind tests, and Vera rebuilt them (rows 79–85).
5. **Release:** Atlas ran the local proof with `npx http-server public -p 8080` and pushed to `main` (rows 98–99).
6. **After release:** at the owner's request, Wren (copy) → Loom (button) → Vera (tests) added **Reset app data** (rows 100–109), and Loom added the course guide link to Resources (rows 110–112). Quill audited the team; Vera reviewed it, and Vera and Ledger fixed two knowledge examples (rows 114–122).
7. **Live fixes (rows 123–144):** Harbor fixed the live CSP for the Netlify badge and Vera added header tests; Wren, Loom and Vera made Extract clear after a save.
8. **Resources and How it works (rows 145–166, 182–206):** Loom (HTML), Sable (CSS) and Wren (copy) reorganized both pages like the course sample; Vera tested them.
9. **Safari (rows 167–181, 207–244, 279):** Ledger hardened the IndexedDB open path, Forge reviewed it, Loom added Repair diagnostics and Safari help, Vera tested it. The owner confirmed the library works in Safari with "Prevent cross-site tracking" on.
10. **Footer (rows 245–278):** Wren (spec) ∥ Sable (red style) ∥ Loom (Source code link and **Reset app data** button) ∥ Vera (tests). Reviews found two bugs (a 10 s dead click when the library was broken, focus lost on close), and Loom fixed both in two more rounds.
11. **Footer label (rows 279–292):** the owner asked to drop the "…" from the footer button. Atlas, run as a subagent without the Agent tool, made that one-label edit itself (row 281). To keep the rule that experts own their files, Atlas then sent it to each owner for review: Loom (HTML) and Vera (tests) adopted it, Wren requested changes to three stale spec sentences and fixed them in round 2, and Sable updated her CSS comment and ui-spec.
12. **Masks and contours, version 2 (rows 293–313):** the course asked for at least three computer-vision techniques from at least two groups, so the set in section 1 was chosen and "Show in photo" was built with the experts. Design ran in parallel: Wren ∥ Sable ∥ Alex (UX and UI specs, CSS, color rules and region fixtures). The engine ran in parallel: Iris ∥ Forge (the regions pipeline, and protocol v2 with a label map). Loom built the UI and Vera tested it. Cross-reviews: Forge and Alex → Iris, Iris → Forge, Alex → Wren, and Wren → Loom, where Wren reviewed the UI in two rounds.
13. **Rubric Part 1: named user, evaluation and "How well it works" (rows 328–337).** The course asked for one named user, a test set of at least 20 images with known right answers, the app's score, and two failures with reasons. The named user is the quilter in "Who it's for" above. Alex built the test set: 26 synthetic photos with 100 true colors, generated deterministically by `tests/eval/make-eval-set.mjs`, with k fixed at 6 and the truth read from a class map, not from the pixels (`docs/evaluation.md`). Vera wrote the scorer, `tests/eval/score.cjs`, with two measures: palette accuracy (a palette color within ΔE2000 10 of a true color, matched one-to-one) and the area count for Show in photo. Result: 93.0 % palette accuracy and a count mean absolute error of 0.47 (76 % exact). The How it works page (`/how-it-works.html#how-well`) shows these numbers and the two failures with their causes: 11-coast-bands (a shaded sky) and 03-gingham (a red split into two clusters). Wren and Vera reviewed the page (APPROVE WITH NITS, rows 335, fixed in round 2).

**Results:** version 2 (log rows 312–313) passes 42/42 unit tests and 277/277 browser tests. Wren's round-3 verdict on the UI was still open at acceptance. At release, 28/28 unit tests and 84/84 browser tests passed. Today (log row 336) 49/49 unit tests and 291/291 browser tests pass. The final reviews were APPROVE or APPROVE WITH NITS, and every nit was fixed before Atlas accepted the work.

## 7. Known limitations

- **Private or Incognito windows** lose the library when the window closes. Browsers can also clear site data under storage pressure, and "Clear site data" deletes the library. Export regularly.
- **k-means is random.** The same photo can give slightly different colors from run to run. Raising the accuracy setting (more attempts) makes results more stable.
- **Single-threaded OpenCV.js build** (no threads, no SIMD). Extraction runs on one worker thread, which is why images are shrunk first.
- **Netlify badge (free tier).** Netlify injects a badge into every page. Its script is allowed by one hash in `script-src`. Its inline CSS needs `'unsafe-inline'` in `style-src`, because the CSS embeds the window size and no hash can cover every size. Scripts stay strict. Details: `docs/04-netlify-deployment.md` §3.1.
- **About 11 MB first load** (`opencv.js` is 10,964,323 bytes). The browser caches it for later visits. The site is live, but this README does not yet record Netlify's compressed transfer size. The post-deploy script (section 4) checks the compressed encoding of `opencv.js` but does not print a byte count, so read the size from DevTools → Network (Transferred column) on the first load.
- **Show in photo** outlines the 9 largest areas per color, and areas under 0.5 % of the sampled pixels are not counted. Limits are in section 1.
- **Browsers other than Chromium.** Safari was confirmed by the owner on the live site (version 1), not by automated tests. Firefox is *unverified*. Version 2 on phones is being checked by the owner.

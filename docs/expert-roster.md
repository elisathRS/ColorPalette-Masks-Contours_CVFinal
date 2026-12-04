# Expert roster: the agent team for the Color Palette Extractor

> **Decision (fixed):** everything runs in the browser and is deployed on **Netlify as a static site**:
> no servers and no API keys. **OpenCV.js** does the computer vision. **WebAssembly** makes it fast and runs
> inside a **Web Worker**. **IndexedDB** keeps the saved palette library.
>
> This roster lists the agents needed to **design, build, test and deploy** the app, and nothing more.
> Architecture and rules: [00-architecture.md](00-architecture.md). Research: [01](01-opencvjs-api-and-loading.md)–[05](05-troubleshooting-hangs-devtools.md).

## 1. The team (11 agents)

**Required by the brief (7):** orchestrator, meta agent, OpenCV.js, WebAssembly, IndexedDB, UI designer (Sable),
UX designer (Wren).
**Added because a browser-only app actually needs them (4):** frontend engineer, color-science expert,
QA/test engineer, Netlify deploy engineer.

| # | Agent id | Persona | Group | One-line job | Owns (docs / code) |
|---|---|---|---|---|---|
| 1 | `orchestrator` | – | Lead | Runs the team: splits the work into tasks, assigns them, enforces the definition of done, and merges results into one coherent app. | `00-architecture.md`, task board, release decisions |
| 2 | `meta-agent` | – | Lead | Designs and maintains the agents themselves (prompts, skill files, roster, handoff templates) and fixes the team when an agent underperforms. | `expert-roster.md`, `agents/*.md` skill/prompt files |
| 3 | `opencvjs-expert` | – | Compute | Owns the computer-vision pipeline: loading OpenCV.js 4.13.0 and turning pixels into a k-means palette with the right Mat types and constants. | `01-…md`, `worker/extract-palette.js`, `worker/color-convert.js` |
| 4 | `webassembly-expert` | – | Compute | Makes the Wasm engine fast and safe: worker architecture, message protocol, Wasm heap/Mat memory discipline, load time and profiling. | `02-…md`, `cv.worker.js`, `js/compute/cv-client.js`, `protocol.js` |
| 5 | `indexeddb-expert` | – | Data | Owns the palette library: schema, versioning and migrations, transactions, multi-tab safety, quota, persistence and export/import. | `03-…md`, `js/storage/*` |
| 6 | `ui-designer-apple-liquid-glass` | **Sable** | Design | Designs the Apple-style "Liquid Glass" visual language (translucent materials, swatch cards, typography, motion, light/dark) and delivers it as CSS tokens and components. | `css/app.css` design tokens, component specs |
| 7 | `ux-designer-apple-hig` | **Wren** | Design | Designs flows and interaction by Apple's Human Interface Guidelines (upload/camera, extract, save, library, error and recovery states) and owns accessibility. | User flows, state inventory, copy, a11y spec |
| 8 | `frontend-engineer` | – | Build | Builds the app shell in vanilla ES modules: controller/state, image acquisition (file, drag & drop, webcam) and the UI views that wire Sable's and Wren's designs to the engine and the library. | `index.html`, `js/main.js`, `js/app/*`, `js/image/*`, `js/ui/*` |
| 9 | `color-science-expert` | – | Compute | Guarantees palette quality: color spaces (RGB/Lab), HEX/RGB formatting, perceptual distance (ΔE), ordering, and handling of transparency and background colors. | `js/color/format.js`, color test fixtures, k/colorSpace defaults |
| 10 | `qa-test-engineer` | – | Quality | Proves it works: Playwright end-to-end tests, known-answer fixtures, memory-leak, multi-tab and quota tests, performance budgets, and DevTools-based diagnosis. | `tests/*`, test reports |
| 11 | `netlify-deploy-engineer` | – | Ship | Ships the static site: publish directory, `_headers`/`netlify.toml`, immutable caching of opencv.js, security headers, post-deploy checks. | `04-…md`, `netlify.toml`, `public/_headers`, deploy checklist |

### Deliberately **not** on the team

| Role | Why not needed |
|---|---|
| Backend / API engineer | No server code, no API (static site) |
| Database administrator | No server database. IndexedDB lives in each user's browser |
| DevOps / cloud infrastructure (Docker, Kubernetes, CI servers) | Netlify builds and serves static files. Git push is the pipeline |
| Secrets / auth / identity engineer | No accounts, no API keys, no login |
| ML engineer (model training, GPU, TensorFlow) | k-means is classical CV in OpenCV. No trained model |
| Native mobile (iOS/Android) engineer | Delivered as a web page. The webcam works through the browser |
| Data/analytics engineer | No telemetry back-end. All data stays on the device |

## 2. Skills and who shares them

**Lead** = accountable owner who reviews all work touching the skill. **Shared with** = agents that must
also have the skill, because they build or check things that depend on it.

| # | Skill | What it covers (for this app) | Lead | Shared with |
|---|---|---|---|---|
| S1 | **OpenCV.js API & k-means pipeline** | `matFromImageData`, `cvtColor`, `resize`, `reshape`, `convertTo(CV_32F)`, `cv.kmeans` (N×3 `CV_32F`, `CV_32S` labels, `TermCriteria_EPS + TermCriteria_MAX_ITER`, `KMEANS_PP_CENTERS`), RGBA order | opencvjs-expert | webassembly-expert, color-science-expert, qa-test-engineer |
| S2 | **OpenCV.js loading & readiness** | `self.Module.onRuntimeInitialized` before `importScripts`, the 4.13.0 thenable trap (never `await cv`), load timeout, build info | opencvjs-expert | webassembly-expert, frontend-engineer, netlify-deploy-engineer |
| S3 | **Wasm memory management** | `cv.Mat`/`MatVector` `delete()` in `finally`, 128 MB → 1 GB heap, detached views after `grow()`, leak detection | webassembly-expert | opencvjs-expert, qa-test-engineer |
| S4 | **Web Worker architecture & message protocol** | Classic worker, transfer of `ImageData.buffer`, versioned envelope, request ids, watchdog → `terminate()` + respawn, error codes | webassembly-expert | frontend-engineer, opencvjs-expert, orchestrator |
| S5 | **Wasm/JS performance profiling** | Load cost of the 10.96 MB single-file build, downscale budget, long-task checks, Chrome Performance and Memory panels | webassembly-expert | qa-test-engineer, opencvjs-expert |
| S6 | **Color science** | RGB vs CIE Lab (8-bit scaling), Lab→RGB of centers, HEX format, ΔE, ordering by share, alpha/background handling, contrast of label text | color-science-expert | opencvjs-expert, ui-designer-apple-liquid-glass, qa-test-engineer |
| S7 | **Image acquisition in the browser** | File input + drag & drop, `createImageBitmap`, canvas downscale, `getImageData`, `getUserMedia` (HTTPS, permission errors, stop tracks), thumbnail `toBlob` | frontend-engineer | opencvjs-expert, ux-designer-apple-hig |
| S8 | **IndexedDB schema, versions & migrations** | `palette-extractor` v1 stores/indexes, fall-through `onupgradeneeded`, record `schema` field, `VersionError` | indexeddb-expert | frontend-engineer, qa-test-engineer |
| S9 | **IndexedDB transactions & multi-tab safety** | One readwrite tx for palette+thumbnail+history, no awaits of non-IDB work in a tx, `blocked` / `versionchange` → `db.close()` | indexeddb-expert | frontend-engineer, qa-test-engineer |
| S10 | **Browser storage limits & data safety** | `navigator.storage.estimate()`/`persist()`, Chrome 60% quota, eviction, Incognito, `QuotaExceededError`, JSON export/import | indexeddb-expert | ux-designer-apple-hig, frontend-engineer |
| S11 | **Vanilla JS app architecture** | Native ES modules without a bundler, layered modules (L1–L6), small observable state store, error mapping, "no infinite spinner" rule | frontend-engineer | orchestrator, webassembly-expert |
| S12 | **Apple HIG interaction design** | Clear primary action, progressive disclosure, feedback for every action, empty/loading/error states, undo for delete, plain-language copy | ux-designer-apple-hig (Wren) | ui-designer-apple-liquid-glass, frontend-engineer |
| S13 | **Accessibility (WCAG 2.2 AA)** | Keyboard operation, focus order, ARIA live status, labels on swatches, contrast on translucent surfaces, `prefers-reduced-motion`, reduced transparency / increased contrast fallbacks | ux-designer-apple-hig (Wren) | ui-designer-apple-liquid-glass, frontend-engineer, qa-test-engineer |
| S14 | **Liquid Glass visual design in CSS** | Translucent layered materials (`backdrop-filter`, tint, specular edge), rounded concentric shapes, system font stack (`-apple-system, system-ui`), light/dark, motion tokens, legibility over any photo. Apple-*style* only: no Apple logos, SF font files or trademarked assets | ui-designer-apple-liquid-glass (Sable) | frontend-engineer, ux-designer-apple-hig |
| S15 | **Design tokens & component specs** | Color/spacing/radius/blur/shadow tokens as CSS custom properties. Specs for swatch card, palette strip, library tile, sheet, toast | ui-designer-apple-liquid-glass (Sable) | frontend-engineer, ux-designer-apple-hig |
| S16 | **Automated testing** | Playwright e2e (bundled Chromium), known-answer fixture (4 colors), persistence-across-reload, two-tab upgrade, quota simulation, 50-run leak test, unit tests for color formatting | qa-test-engineer | opencvjs-expert, indexeddb-expert, color-science-expert, frontend-engineer |
| S17 | **Chrome DevTools diagnostics & recovery** | Application → IndexedDB (view, refresh, delete DB), Storage → Clear site data / custom quota, Memory heap snapshots, Performance, Task Manager | qa-test-engineer | indexeddb-expert, webassembly-expert, netlify-deploy-engineer, ux-designer-apple-hig (for the in-app Repair screen) |
| S18 | **Netlify static deployment** | Publish dir `public`, `_headers`/`netlify.toml` syntax, edge vs browser caching defaults, immutable `/vendor/opencv-4.13.0/*`, no SPA catch-all, `application/wasm` if a split build is used, `curl -sI` checks | netlify-deploy-engineer | webassembly-expert, qa-test-engineer |
| S19 | **Static-site security & privacy** | HTTPS-only APIs, `Permissions-Policy: camera=(self)`, Content-Security-Policy that allows the worker and no third-party origins, `nosniff`, no secrets, all images stay on the device | netlify-deploy-engineer | frontend-engineer, orchestrator |
| S20 | **Planning & definition of done** | Task breakdown by layer, dependency order, acceptance criteria (00 §7), review gates, release go/no-go | orchestrator | meta-agent |
| S21 | **Agent design & team governance** | Writing agent prompts and skill files, scoping each agent to its layer, handoff templates, measuring and correcting agent output | meta-agent | orchestrator |
| S22 | **Technical documentation** | Keeping `docs/00–05` and the protocol/schema sections current. Every interface change is documented in the same PR | orchestrator | meta-agent, and every agent for the doc it owns |

### Skill matrix (L = lead, ● = shared)

| Skill | orch | meta | opencv | wasm | idb | Sable (UI) | Wren (UX) | frontend | color | qa | netlify |
|---|---|---|---|---|---|---|---|---|---|---|---|
| S1 OpenCV.js & k-means | | | **L** | ● | | | | | ● | ● | |
| S2 OpenCV loading/readiness | | | **L** | ● | | | | ● | | | ● |
| S3 Wasm memory | | | ● | **L** | | | | | | ● | |
| S4 Worker & protocol | ● | | ● | **L** | | | | ● | | | |
| S5 Performance profiling | | | ● | **L** | | | | | | ● | |
| S6 Color science | | | ● | | | ● | | | **L** | ● | |
| S7 Image acquisition | | | ● | | | | ● | **L** | | | |
| S8 IDB schema & migrations | | | | | **L** | | | ● | | ● | |
| S9 IDB transactions & tabs | | | | | **L** | | | ● | | ● | |
| S10 Storage limits & safety | | | | | **L** | | ● | ● | | | |
| S11 Vanilla JS architecture | ● | | | ● | | | | **L** | | | |
| S12 Apple HIG interaction | | | | | | ● | **L** | ● | | | |
| S13 Accessibility | | | | | | ● | **L** | ● | | ● | |
| S14 Liquid Glass CSS | | | | | | **L** | ● | ● | | | |
| S15 Tokens & components | | | | | | **L** | ● | ● | | | |
| S16 Automated testing | | | ● | | ● | | | ● | ● | **L** | |
| S17 DevTools diagnostics | | | | ● | ● | | ● | | | **L** | ● |
| S18 Netlify deployment | | | | ● | | | | | | ● | **L** |
| S19 Security & privacy | ● | | | | | | | ● | | | **L** |
| S20 Planning & DoD | **L** | ● | | | | | | | | | |
| S21 Agent design | ● | **L** | | | | | | | | | |
| S22 Documentation | **L** | ● | ● | ● | ● | ● | ● | ● | ● | ● | ● |

Most-shared skills, which make good pairing points for handoffs:
- **S4 Worker & protocol**: the contract between frontend-engineer (main thread) and webassembly-expert/opencvjs-expert (worker).
- **S16 Automated testing**: QA plus every builder. Each builder ships tests for their layer.
- **S17 DevTools diagnostics**: shared by QA, data, compute and deploy. Wren turns it into the user-facing Repair screen.
- **S6 Color science**: sits between OpenCV output, the visual design (Sable) and tests.

## 3. How the team works through the project

| Phase | Lead agents | Supporting | Output / gate |
|---|---|---|---|
| 0 · Team setup | meta-agent | orchestrator | One prompt/skill file per agent. This roster approved |
| 1 · Design | Wren (flows, states, a11y), Sable (visual system) | color-science-expert, frontend-engineer | Flow diagrams, state inventory, CSS tokens and component specs. Gate: orchestrator sign-off |
| 2 · Engine | opencvjs-expert, webassembly-expert | color-science-expert, qa-test-engineer | Worker + protocol (00 §5). Gate: known-answer smoke test passes and the leak test is flat |
| 3 · Library | indexeddb-expert | frontend-engineer, qa-test-engineer | DB v1, repos, export/import. Gate: reload, two-tab and quota tests pass |
| 4 · App assembly | frontend-engineer | Sable, Wren, all engine/data agents | Upload/webcam → extract → save → library, Repair screen. Gate: 00 §7 UI checklist |
| 5 · Verify | qa-test-engineer | everyone (fix owners) | Full e2e suite, performance budget, accessibility audit |
| 6 · Deploy | netlify-deploy-engineer | webassembly-expert, qa-test-engineer | Netlify production deploy from `main`. Gate: 04 §5 `curl -sI` checklist and the cache check |
| 7 · Retro | orchestrator, meta-agent | – | Update docs and agent prompts with lessons learned |

Rules of engagement:
1. The **orchestrator** is the only agent that assigns work and merges to `main`. Agents hand back a summary,
   changed files, tests run and open risks.
2. Each layer has **one lead**. Changes to someone else's files go through that lead's review.
3. **Interface changes** (message protocol, DB schema, design tokens) are made by the lead, documented in
   `00-architecture.md` in the same change, and announced to every agent that shares the skill.
4. Nothing is "done" without its test (S16) and its doc update (S22).
5. Hard constraints for every agent: no servers, no API keys, no third-party runtime origins, and every wait in
   the UI has a timeout.

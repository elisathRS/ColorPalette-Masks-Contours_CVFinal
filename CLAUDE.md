# CLAUDE.md: Color Palette Extractor (CV final project)

## What this project is
A **Color Palette Extractor** that runs 100% in the browser. The user uploads a photo (or takes one with the webcam). **OpenCV.js 4.13.0**
(OpenCV compiled to WebAssembly) runs **k-means** on the pixels inside a **Web Worker** and returns the photo's main colors as a palette:
RGB, HEX and the share of the image each color covers. **IndexedDB** keeps every palette in a library that survives a refresh.

## Fixed decisions (don't re-litigate)
- **Static site on Netlify.** No servers, no backend, no API keys, no build step, no third-party runtime origins. All app files live in `public/`.
- **OpenCV.js** is vendored at `public/vendor/opencv-4.13.0/opencv.js` (the official single-file build from `https://docs.opencv.org/4.13.0/opencv.js`).
  It is loaded **only inside the classic Web Worker** (`public/cv.worker.js`). The main thread never calls `cv.*`.
  - Never `await cv` or resolve a Promise with `cv` (it is a thenable). Wait for `Module.onRuntimeInitialized`, then post `cv-ready`.
  - Use `cv.TermCriteria_EPS + cv.TermCriteria_MAX_ITER` (not `TERM_CRITERIA_*`). 4.13.0 has no `Mat.reshape`: build the N×3 `CV_32F` samples with
    `data32F.set(...)`.
- **Every `cv.Mat` / `cv.MatVector` is deleted in `try/finally`.** Images are downscaled to ≤ 200–400 px before k-means.
- **IndexedDB** database `palette-extractor`, version 1, stores `palettes`, `thumbnails` (Blob previews), `settings` and `history`. `favorite` is stored as
  `0|1` (booleans aren't valid keys). One `readwrite` transaction per save; never await non-IndexedDB work inside it. Handles `onblocked` and
  `onversionchange`. The Repair screen offers restart engine, export and reset library.
- **Every wait in the UI has a timeout and an error state.** No infinite spinners.
- **Apple-style UX (HIG) and UI (Liquid Glass on controls and chrome only).** The photo and the swatches stay solid and true-color.
  No Apple logos, SF font files or other trademarked assets.
- **Security headers:** the page CSP has no `eval`. Only `/cv.worker.js` gets `script-src 'self' 'unsafe-eval'`, which opencv.js 4.13.0 needs. The verified
  `_headers` is in `knowledge/netlify-deploy-engineer/examples/01-headers-file-checked/`.

### Frozen interfaces (change only through Atlas + the owner)
| Interface | Where | Owner |
|---|---|---|
| Worker message protocol (both `protocol.js` files identical) | `docs/00-architecture.md` §5 | Forge |
| IndexedDB schema `palette-extractor` v1 | `docs/03-indexeddb-storage.md` §2 | Ledger |
| Design token names | `design-tokens-components` skill | Sable |
| Color object `{ rgb:[r,g,b], hex:'#RRGGBB', share }`, sorted by share | `docs/00-architecture.md` | Alex |

## The team
Project subagents live in `.claude/agents/`, skills in `.claude/skills/`, and knowledge in `knowledge/<agent>/{docs,examples}`.

| Agent | Persona | Model | Owns |
|---|---|---|---|
| `orchestrator` | Atlas | opus | Plan, task cards, parallel runs, hand-offs, definition of done, merge and push to `main` |
| `meta-agent` | Quill | sonnet | Agent, skill and knowledge files; this file; roster and agent-brains docs |
| `opencvjs-expert` | Iris | opus | Vision pipeline: `worker/extract-palette.js`, `worker/color-convert.js` |
| `webassembly-expert` | Forge | opus | `cv.worker.js`, `cv-client.js`, both `protocol.js`, Wasm memory, performance |
| `indexeddb-expert` | Ledger | sonnet | `js/storage/*`: schema, migrations, repos, quota, export/import, reset |
| `ux-designer-apple-hig` | Wren | sonnet | Flows, the state inventory, copy, accessibility, Repair screen |
| `ui-designer-apple-liquid-glass` | Sable | sonnet | Visual style, design tokens, `css/app.css` |
| `frontend-engineer` | Loom | sonnet | HTML shell, main-thread wiring, image input and camera, UI views |
| `color-science-expert` | Alex | sonnet | Palette quality, Lab ↔ RGB, HEX, ΔE, swatch contrast, color fixtures |
| `qa-test-engineer` | Vera | sonnet | Real-browser and unit tests, budgets, DevTools diagnosis |
| `netlify-deploy-engineer` | Harbor | haiku | `netlify.toml`, `public/_headers`, vendored OpenCV, deploy checks |

Details: `docs/expert-roster.md` (roles and skill matrix) and `docs/agent-brains.md` (models and personalities).

## How the team works
1. **The orchestrator (Atlas) is the only entry point.** The user talks to Atlas:
   ```bash
   claude --agent orchestrator --model opus
   ```
2. **Experts run in parallel.** Atlas launches every expert whose inputs are ready at the same time (several Agent calls in one message) and only waits
   when one expert needs another's output. Peer reviews also run in parallel. Typical groups: Design = Wren ∥ Sable ∥ Alex, Engine = Iris ∥ Forge ∥ Vera,
   Library = Ledger ∥ Vera, Deploy = Harbor ∥ Vera (phases and gates: `docs/expert-roster.md` §3). Atlas doesn't pass `model` on the Agent call.
3. **Agents hand work to each other through the orchestrator, never directly.** Experts have no `Agent` or `SendMessage` tool. An expert returns a
   hand-off report to Atlas (`Summary · Files · Tests · Interfaces · Risks · Next`). Atlas passes the files and summary to the next expert in a task card
   (`Goal · Context to read · Files you own · Interfaces you must not change · Acceptance criteria · Tests to add/run`).
4. **Peer review before acceptance.** Atlas asks a different expert to review each deliverable (`peer-review-protocol` skill: who reviews whom, the
   verdict format, at most two rounds). The reviewer doesn't edit; changes go back through Atlas to the author. Only Atlas accepts work, changes a
   frozen interface (with its owner) and pushes to `main`. Nothing is accepted without its tests and doc update (`docs/00-architecture.md` §7).
5. **Every agent reads its knowledge folder first, plus this file,** and prefers them over memory.
6. **Hand-offs and review verdicts are logged in `docs/handoff-log.md`.** Only Atlas writes there.

## Conventions
- Plain HTML, CSS and native ES modules. The OpenCV worker is a classic script (it uses `importScripts`).
- Test locally with a static server, never `file://` (workers and IndexedDB need http):
  ```bash
  npx http-server public -p 8080
  ```
- Browser tests use Playwright with the pre-installed Chromium (`require('playwright')`). Don't run `playwright install`. Use `--trace off`:
  ```bash
  npx playwright test --trace off
  ```
- Rerun the knowledge examples (results go to `knowledge/_verify/RESULTS.md`). Install their dependencies once:
  ```bash
  cd knowledge/_verify && npm install
  ```
  Then, from the repo root:
  ```bash
  OPENCV_JS=/path/to/opencv.js node knowledge/_verify/run-all.mjs
  ```
- Check the agent and skill files after editing them:
  ```bash
  claude plugin validate .claude/agents
  ```
  ```bash
  claude plugin validate .claude/skills
  ```
- Research notes: `docs/00-architecture.md` … `docs/05-troubleshooting-hangs-devtools.md`.

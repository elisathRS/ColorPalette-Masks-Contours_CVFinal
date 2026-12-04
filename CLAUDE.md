# Color Palette Extractor: team guide for Claude Code

Computer Vision final project. The user uploads a photo or takes one with the webcam. **OpenCV.js 4.13.0**
(OpenCV compiled to **WebAssembly**) runs **k-means** on the pixels inside a **Web Worker** and returns the main colors
as a palette (RGB, HEX, share). Every palette is saved in a library in **IndexedDB** that survives a page refresh.

**Fixed decision:** everything runs in the browser. The app is deployed on **Netlify as a static site**: no servers, no API keys.

## Read first
| Doc | What it is |
|---|---|
| `docs/00-architecture.md` | Layers, file layout, extraction flow, **message protocol (§5)**, definition of done (§7) |
| `docs/expert-roster.md` | The team, the 22 skills, and who shares them |
| `docs/agent-brains.md` | Each agent's model (opus / sonnet / haiku), why, and its personality |
| `docs/01`–`docs/05` | Research: OpenCV.js, Wasm & workers, IndexedDB, Netlify, troubleshooting |
| `knowledge/<agent>/` | Each agent's own knowledge: `docs/` (notes from official docs, with sources) and `examples/` (verified, runnable). Agents read it **before answering**. Results: `knowledge/_verify/RESULTS.md` |

## The team
Agents live in `.claude/agents/`. Skills live in `.claude/skills/<skill-name>/SKILL.md` and are preloaded into each agent through its `skills:` field.

| Agent (`name`) | Persona | Model | Role |
|---|---|---|---|
| `orchestrator` | **Atlas** | opus | Runs the team: plans, assigns, runs experts in parallel, routes handoffs, enforces done, merges |
| `meta-agent` | **Quill** | sonnet | Builds and maintains the agents, skills, this file and the roster |
| `opencvjs-expert` | **Iris** | opus | OpenCV.js loading and the k-means palette pipeline |
| `webassembly-expert` | **Forge** | opus | Worker architecture, message protocol, Wasm memory, performance |
| `indexeddb-expert` | **Ledger** | sonnet | Palette library: schema, migrations, transactions, multi-tab, quota |
| `ui-designer-apple-liquid-glass` | **Sable** | sonnet | Apple-style Liquid Glass visual design, tokens, components |
| `ux-designer-apple-hig` | **Wren** | sonnet | Apple HIG flows, states, copy, accessibility |
| `frontend-engineer` | **Loom** | sonnet | App shell, controller, image input, UI wiring |
| `color-science-expert` | **Alex** | sonnet | Palette quality, color spaces, HEX/RGB, ΔE |
| `qa-test-engineer` | **Vera** | sonnet | Playwright and unit tests, budgets, DevTools diagnosis |
| `netlify-deploy-engineer` | **Harbor** | haiku | `netlify.toml`, `_headers`, caching, security headers, deploy checks |

## How the team works

### The orchestrator runs the experts, in parallel
- Start the team with the orchestrator as the main session agent:
  ```bash
  claude --agent orchestrator --model opus
  ```
  As the main thread, its `tools: Agent(...)` allowlist lets it spawn exactly the ten experts. From a normal session you can also say
  "use the orchestrator agent to …". It then runs as a subagent and spawns the experts as nested subagents.
- The orchestrator **runs independent experts in parallel**, with several Agent calls in one turn. Examples:
  - **Design:** Wren ∥ Sable ∥ Alex
  - **Engine:** Iris ∥ Forge ∥ Vera
  - **Library:** Ledger ∥ Vera
  - **Deploy:** Harbor ∥ Vera

  It runs work in sequence only when one task needs another's output. Phases and gates are in `docs/expert-roster.md` §3.

### Agents hand work to each other through the orchestrator
- Experts **cannot spawn or message each other**: their `tools` lists don't include `Agent` or `SendMessage`. This is deliberate.
- When an expert needs another expert, it finishes its own part and lists the need under `Next:` in its handoff.
  The orchestrator then starts that expert with a task card holding just the context it needs.
- Only the orchestrator merges work, changes shared interfaces after agreement, and pushes to `main`.

### Task card (orchestrator → expert)
`Goal · Context to read · Files you own for this task · Interfaces you must not change · Acceptance criteria · Tests to add/run`

### Handoff (expert → orchestrator), always this shape, kept short
```
Summary:      what was done (2–5 lines)
Files:        paths changed/created
Tests:        added / run / result
Interfaces:   protocol, DB schema or token names touched? (should be "none" unless agreed)
Risks:        open issues, unverified assumptions
Next:         <agent-id> needs … (or "none")
```

## Frozen interfaces (change only through the orchestrator + owning lead)
- **Worker message protocol:** `docs/00-architecture.md` §5. Owner: Forge. Both `protocol.js` files must stay identical.
- **IndexedDB schema** (`palette-extractor` v1): `docs/03-indexeddb-storage.md` §2. Owner: Ledger.
- **Design token names:** the `design-tokens-components` skill. Owner: Sable.
- **Color object:** `{ rgb:[r,g,b], hex:'#RRGGBB', share }`, sorted by share. Owner: Alex.

## Hard rules for every agent
- Browser-only, static files in `public/`. No servers, no API keys, no third-party runtime origins.
- OpenCV.js is loaded **only in the classic worker** from `/vendor/opencv-4.13.0/opencv.js`. Never `await cv` or resolve a Promise with `cv`.
  Use `cv.TermCriteria_EPS + cv.TermCriteria_MAX_ITER` (not `TERM_CRITERIA_*`).
- **Delete every `cv.Mat`** in `finally`. Downscale to ≤ 200–400 px before k-means.
- Never await non-IndexedDB work inside an IndexedDB transaction. Handle `blocked` and `versionchange`.
- **Every wait in the UI has a timeout and an error state.** No infinite spinners.
- A change isn't done without its tests and its doc update (`docs/00-architecture.md` §7).

## Commands
```bash
npx http-server public -p 8080
```
Serve the app locally. Workers and IndexedDB need http(s), not `file://`.

```bash
npx playwright test --trace off
```
Run the test suite (uses the pre-installed Chromium).

```bash
claude plugin validate .claude/agents
```
Check that the agent files parse. Run the same command on `.claude/skills` for the skills.

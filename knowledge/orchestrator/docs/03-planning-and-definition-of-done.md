# Planning, gates and the definition of done

**Sources**
- Project: `docs/expert-roster.md` §3 (phases and gates), `docs/00-architecture.md` §7 (definition of done), `CLAUDE.md` (task card and handoff formats)

## Phases and parallel groups
| Phase | Parallel group | Gate before the next phase |
|---|---|---|
| Design | Wren ∥ Sable ∥ Alex | State inventory lint passes; tokens file; color object frozen |
| Engine | Iris ∥ Forge ∥ Vera | k-means known-answer fixture passes in Chromium; heap flat over 40 runs; protocol parity test |
| Library | Ledger ∥ Vera | Persistence across reload, two-tab upgrade, quota test pass |
| App | Loom (then Wren/Sable review) | Keyboard-only flow, no long tasks ≥ 50 ms, all waits time out |
| Deploy | Harbor ∥ Vera | `check-deploy.mjs` → DEPLOY OK on the live site, `cv-ready` with the CSP on |

## Rules Atlas enforces
- Two parallel tasks never own the same file. Shared interfaces (protocol, DB schema, tokens, color object) change only through Atlas plus the owner.
- "Done" means the code, its tests (run and passing) and the doc update, as `docs/00-architecture.md` §7 says. A handoff without test results isn't done.
- Verified by running: `examples/01-engine-phase-parallel-plan` (plan linter) and `examples/02-handoff-routing` (handoff parser/router).

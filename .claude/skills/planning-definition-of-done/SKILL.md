---
name: planning-definition-of-done
description: "Planning and running the build of the Color Palette Extractor: phases, task breakdown by layer, dependency order, which experts can run in parallel, acceptance criteria and the definition of done (00-architecture §7), review gates and go/no-go. Use when planning work, assigning tasks to agents, or deciding whether a task or release is done."
---

# Planning & definition of done (skill S20)

Sources: `docs/expert-roster.md` §3 (phases), `docs/00-architecture.md` §7 (definition of done).

## Phases and parallelism
| Phase | Run in parallel | Gate |
|---|---|---|
| 1 Design | Wren (flows/states/a11y) ∥ Sable (tokens/components) ∥ Alex (color rules) | Orchestrator sign-off on state inventory + tokens |
| 2 Engine | Iris (pipeline) ∥ Forge (worker/protocol/memory) ∥ Vera (fixtures, smoke + leak tests) | Smoke test passes, leak test flat |
| 3 Library | Ledger (DB, repos) ∥ Vera (persistence/multi-tab/quota tests) | Tests pass |
| 4 Assembly | Loom (app) with Sable/Wren reviews | UI checklist in 00 §7 |
| 5 Verify | Vera (full suite) → fixes routed to owners | All green |
| 6 Deploy | Harbor ∥ Vera (post-deploy checks) | 04 §5 checklist |

Phases 1, 2 and 3 can overlap once the interfaces are frozen: the protocol (00 §5), the DB schema (03 §2) and the token names.

## Task card (what the orchestrator sends an expert)
`Goal · Context files to read · Files you own for this task · Interfaces you must not change · Acceptance criteria · Tests to add/run · Return format (handoff, see CLAUDE.md)`

## Definition of done (every task)
- Acceptance criteria met, with tests added and passing (`automated-testing`).
- No interface changed without updating `docs/00-architecture.md` and both sides of the contract.
- No `cv.Mat` leak, no unbounded wait, no third-party origin.
- Docs updated (`technical-documentation`). Handoff returned.

---
name: technical-documentation
description: "Keeping the project documentation in docs/ accurate: which doc owns which topic (00 architecture, 01 OpenCV.js, 02 Wasm/workers, 03 IndexedDB, 04 Netlify, 05 troubleshooting, expert-roster), updating docs in the same change as interfaces, citing sources, marking unverified claims. Use after any change to an interface, schema, header, flow or team setup."
---

# Technical documentation (skill S22)

## Doc ownership
| Doc | Owner agent | Update when… |
|---|---|---|
| `docs/00-architecture.md` | orchestrator (Atlas) | layers, files, flow, **protocol §5**, definition of done change |
| `docs/01-opencvjs-api-and-loading.md` | opencvjs-expert (Iris) | pipeline, OpenCV version or API usage changes |
| `docs/02-webassembly-memory-and-workers.md` | webassembly-expert (Forge) | worker or memory strategy changes |
| `docs/03-indexeddb-storage.md` | indexeddb-expert (Ledger) | schema, `DB_VERSION`, quota handling change |
| `docs/04-netlify-deployment.md` | netlify-deploy-engineer (Harbor) | headers, caching or deploy steps change |
| `docs/05-troubleshooting-hangs-devtools.md` | qa-test-engineer (Vera) | new failure mode or recovery step |
| `docs/expert-roster.md`, `CLAUDE.md` | meta-agent (Quill) | team, agent or skill changes |

## Rules
- Update docs **in the same change** as the code or interface.
- Use facts with sources. Mark anything inferred or untested as *Unverified* and say how to verify it.
- Keep `docs/README.md` (index and key findings) consistent with the topic docs.
- Write for the next agent: exact names, file paths, versions and commands. No vague "configure appropriately".

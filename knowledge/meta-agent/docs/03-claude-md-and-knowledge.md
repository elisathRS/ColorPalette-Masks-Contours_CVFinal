# CLAUDE.md, knowledge folders, and keeping agents accurate

**Sources**
- Claude Code docs, *Memory* (CLAUDE.md): https://code.claude.com/docs/en/memory
- Claude Code docs, *Create custom subagents*: https://code.claude.com/docs/en/sub-agents

## What the docs say
- "Claude treats CLAUDE.md files as context, not enforced configuration, so how you write instructions affects how reliably Claude follows them. Write
  instructions that are **concrete enough to verify**: 'Run `npm test` before committing' instead of 'Test your changes'".
- "**Size**: target under 200 lines per CLAUDE.md file. Longer files consume more context and reduce adherence." Path-scoped rules load only for matching
  files. Imports organize a long file "but don't reduce its context cost".

## Our structure
| Where | What | Loaded |
|---|---|---|
| `CLAUDE.md` | team, frozen interfaces, hard rules, commands (< 200 lines) | every session |
| `.claude/agents/<id>.md` | persona, ownership, rules, "Before you answer" | when that agent runs |
| `.claude/skills/<skill>/SKILL.md` | shared competence | preloaded via `skills:` |
| `knowledge/<id>/docs/` | reference notes from official docs, each with its source link | read first by that agent |
| `knowledge/<id>/examples/` | 2–3 small, correct, **runnable** examples (`verify.mjs`) | read first. Run with `node knowledge/_verify/run-all.mjs` |

## Governance rules for Quill
- Any fact learned by running code (e.g. no `Mat.reshape` in 4.13.0, booleans aren't IndexedDB keys, opencv.js needs `'unsafe-eval'` in the worker) is
  updated in **every** place that states it: the knowledge note, the skill, the agent and `docs/`. Grep for the old claim.
- A new agent gets `knowledge/<id>/{docs,examples}` in the same change as its `.claude/agents/<id>.md`.
- Re-run `run-all.mjs` after editing any example. `RESULTS.md` must show no FAILED rows.

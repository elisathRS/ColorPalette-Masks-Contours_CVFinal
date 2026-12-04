# Example 01: an engine-phase plan with parallel task cards, linted (Node)

`plan.json` is what Atlas sends before spawning **Iris ∥ Forge ∥ Vera** in one turn. Each card has the six fields from CLAUDE.md
(Goal · Context to read · Files you own · Interfaces you must not change · Acceptance criteria · Tests). Harbor is chained after Forge.

`lint-plan.mjs` checks that a plan is safe to run in parallel: every agent exists in `.claude/agents/`, every card is complete, and **no file is owned by two
parallel tasks**. `verify.mjs` lints the real plan and three broken variants. Run: `node verify.mjs`.
Source: Claude Code *subagents* (parallel and chained subagents); CLAUDE.md.

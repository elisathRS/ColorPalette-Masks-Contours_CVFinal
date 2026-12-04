---
name: agent-design-governance
description: "Designing and governing the agent team in .claude/agents and .claude/skills: subagent frontmatter (name, description, tools, skills, color), skill frontmatter and naming, scoping each agent to its layer, preloading skills, keeping handoffs through the orchestrator, evaluating and correcting agents. Use when adding, changing or auditing an agent or skill."
---

# Agent design & team governance (skill S21)

Official references: Claude Code docs *Create custom subagents* and *Extend Claude with skills*. Roster: `docs/expert-roster.md`.

## Subagent files (`.claude/agents/<id>.md`)
- YAML frontmatter on the **first line**. `name` (the roster id, no `:`) and `description` (when to delegate) are required.
- `tools`: list only what the role needs. **Experts don't get `Agent` or `SendMessage`**, so they can't spawn or message each other
  and all handoffs go through the orchestrator.
- `skills`: preloads the full skill content at startup (max 32 names). It must match the roster's skill matrix exactly.
- `model`: `opus` for hard reasoning (orchestrator, OpenCV.js, WebAssembly), `sonnet` for everyday engineering and design, `haiku` for small,
  well-defined checklists. An Agent call's `model` parameter overrides it, so the orchestrator doesn't pass one.
- Body = system prompt: persona, a `## Personality` section, mission, owned files, boundaries, workflow, handoff format, definition of done.
- The orchestrator's `tools` uses `Agent(<expert ids>)`. That allowlist applies when it runs as the main thread (`claude --agent orchestrator`).

## Skill files (`.claude/skills/<name>/SKILL.md`)
- `name` is kebab-case and matches the folder. `description` puts the use case first (description + when_to_use ≤ 1,536 chars).
- **Never** set `disable-model-invocation: true` on a skill an agent preloads (it would be skipped).
- Keep each skill focused. Link to `docs/` for depth instead of copying it.

## Governance
- A roster change means updating `docs/expert-roster.md`, the agent file, the `skills:` lists, `CLAUDE.md` and `docs/agent-brains.md` (model, personality) together.
- Check after edits: every `skills:` entry has a folder, every skill is used by at least one agent, and frontmatter parses
  (`claude plugin validate .claude/agents` where the CLI is available).
- When an agent underperforms, sharpen its description (for routing), its boundaries, or its skill. Don't widen its tools.

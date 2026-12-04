# Skill files (`.claude/skills/<skill-name>/SKILL.md`)

**Source:** Claude Code docs, *Extend Claude with skills*: https://code.claude.com/docs/en/skills

## What the docs say
- Project skills: `.claude/skills/<skill-name>/SKILL.md` (personal: `~/.claude/skills/…`). The folder name becomes the command name.
- Frontmatter: `name` (optional: "Command name shown in the `/` menu. Defaults to the directory name"), `description` (recommended: "What the skill does and
  when to use it … Put the key use case first: the combined `description` and `when_to_use` text is truncated at **1,536 characters** in the skill
  listing"), `when_to_use`, `argument-hint`, `disable-model-invocation`, …
- `disable-model-invocation: true` stops Claude from invoking the skill on its own, which also means **it can't be preloaded** into a subagent (sub-agents page).
- A skill can ship supporting files (scripts, templates) next to `SKILL.md`.

## Our conventions
- One skill per reusable competence (22 skills, matrix in `docs/expert-roster.md`). Each is shared by every agent that needs it, via `skills:`.
- Descriptions start with the capability, then "Use when …". Keep them well under 1,536 characters.
- No skill uses `disable-model-invocation` (they're all preloaded).
- Verified by running: `examples/02-skill-and-wiring-check` checks every `skills:` entry of every agent resolves to a folder, ≤ 32 per agent, and that every
  skill is used by at least one agent.

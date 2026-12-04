# Example 02: skill files and agent ⇄ skill wiring, checked (Node + Claude Code CLI)

What good looks like: every `skills:` entry in an agent resolves to `.claude/skills/<name>/SKILL.md`, and no agent preloads more than 32 (the docs' limit).
Every skill has a description under the 1,536-character listing cap, no skill sets `disable-model-invocation` (that would block preloading), and **no skill
is orphaned**. `verify.mjs` prints the skill → agents matrix (it should match `docs/expert-roster.md`) and runs `claude plugin validate .claude/skills`.

Run: `node verify.mjs`. Source: Claude Code *skills* (frontmatter reference) and *subagents* (`skills` field).

# Example 01: agent template, validated with the real CLI (Claude Code 2.1.336)

- `agents/example-expert.md` is the template for a new expert: required `name` and `description`, a tool list without `Agent`/`SendMessage`, `skills:` to preload,
  `color`, and the body sections every agent has, including **Before you answer**.
- `verify.mjs` runs `claude plugin validate` on the template **and on `.claude/agents/`**. Then it checks our conventions on all 11 agents: name = filename,
  experts can't spawn, a "Before you answer" section exists, and `knowledge/<id>/docs` and `examples` exist.

Run: `node verify.mjs` (prints SKIP if the `claude` CLI isn't installed). Source: Claude Code *subagents* (frontmatter fields).

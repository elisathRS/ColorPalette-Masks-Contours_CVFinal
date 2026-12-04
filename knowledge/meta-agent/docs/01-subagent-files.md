# Subagent files (`.claude/agents/*.md`)

**Source:** Claude Code docs, *Create custom subagents*: https://code.claude.com/docs/en/sub-agents

## What the docs say
- Project subagents live in `.claude/agents/`. Each is a Markdown file with YAML frontmatter, and the body is the system prompt.
- `name` (**required**): "Unique identifier of at most 256 characters … The filename doesn't have to match. Names can't contain `:`" (reserved for plugins).
- `description` (**required**): "When Claude should delegate to this subagent". "Claude uses each subagent's description to decide when to delegate … Those
  descriptions take up context, so keep them short." Over 15,000 tokens of combined descriptions triggers a startup warning.
- `tools`: "a comma-separated string such as `Read, Grep, Bash` or a YAML list. Inherits every tool available to subagents if omitted." `Agent(type, …)`
  restricts spawning, but "applies only to an agent running as the main thread with `claude --agent`".
- `skills`: "The full content of each listed skill is injected into the subagent's context at startup, up to the first **32** distinct names". It controls
  preloading, not access. "You can't preload skills that set `disable-model-invocation: true`".
- `color`: display color (`red`, `blue`, `green`, `yellow`, `purple`, `orange`, `pink`, `cyan`). It's ignored in the `--agents` JSON form.
- Other fields: `disallowedTools`, `model`, `permissionMode`, `mcpServers`, `hooks`, `maxTurns`, `memory`, `effort`, `background`, `isolation`, …

## Our conventions (Quill owns them)
- File name = `name` = the agent id in `docs/expert-roster.md`. The persona appears in the description's first words ("Iris, the OpenCV.js expert. Use for …").
- Experts never get `Agent` or `SendMessage`. Only `orchestrator` has `Agent(<the ten experts>)`.
- Every agent body has: persona, Owns, Mission, Non-negotiables, **Before you answer** (read `knowledge/<name>/` first), Done when, Handoff.
- Validate after every change: `claude plugin validate .claude/agents` (verified working with Claude Code 2.1.336 in `examples/01`).

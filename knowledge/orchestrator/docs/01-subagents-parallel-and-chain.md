# Running experts: parallel, chained, and who can spawn whom

**Source:** Claude Code docs, *Create custom subagents*: https://code.claude.com/docs/en/sub-agents

## What the docs say
- Parallel: "spawn multiple subagents to work simultaneously … Each subagent explores its area independently, then Claude synthesizes the findings."
  Warning: "When subagents complete, their results return to your main conversation. Running many subagents that each return detailed results can consume
  significant context".
- Chain: "For multi-step workflows, ask Claude to use subagents in sequence. Each subagent completes its task and returns results to Claude, which then passes
  relevant context to the next subagent."
- Delegation: "Claude uses each subagent's description to decide when to delegate tasks … write a clear description … Those descriptions take up context, so
  keep them short."
- Spawn control: "When an agent runs as the main thread with `claude --agent`, it can spawn subagents using the Agent tool. To restrict which subagent types it
  can spawn, use `Agent(agent_type)` syntax in the `tools` field." "If you omit `Agent` from the `tools` list entirely, the agent can't spawn any subagents".
  "The `Agent(agent_type)` allowlist syntax applies only to an agent running as the main thread with `claude --agent`."
- Nesting: "a subagent can spawn subagents of its own, up to three layers below the main conversation. At the depth limit, Claude Code withholds the
  `Agent` tool".

## What it means for Atlas
- Start as the main thread: `claude --agent orchestrator`. Then `tools: Agent(meta-agent, opencvjs-expert, …)` limits spawning to exactly our ten experts.
- Experts have no `Agent` tool, so they **can't spawn each other**. Every handoff comes back to Atlas (`Next:` in the handoff) and is routed from there.
- Run in parallel only when tasks don't share files or wait on each other's output. Otherwise chain them and pass only the needed context forward.
- Ask experts for the short handoff format, so results don't flood the context.

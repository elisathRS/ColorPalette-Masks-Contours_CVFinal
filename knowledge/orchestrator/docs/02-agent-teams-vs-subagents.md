# Agent teams vs subagents, and project memory

**Sources**
- Claude Code docs, *Agent teams*: https://code.claude.com/docs/en/agent-teams
- Claude Code docs, *Memory* (CLAUDE.md): https://code.claude.com/docs/en/memory

## What the docs say
- Agent teams: "Both agent teams and subagents let you parallelize work, but they operate differently." Subagents run inside one session and report back
  to it; an agent team is a coordinated set of separate sessions.
- Memory: CLAUDE.md files hold project instructions that are loaded into sessions. Keep them concise and specific. Auto memory is loaded "up to the first
  200 lines".

## Decision for this project
- We use **subagents** run by Atlas (one session, results come back to Atlas, Atlas merges). It's simpler and matches "handoffs only through the orchestrator".
  Agent teams would let experts talk to each other directly, which we deliberately don't allow.
- `CLAUDE.md` is the shared contract (frozen interfaces, hard rules). Each expert's detailed knowledge lives in `knowledge/<agent>/`, which every agent reads
  first ("Before you answer").

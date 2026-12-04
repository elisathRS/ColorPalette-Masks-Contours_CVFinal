# Example 02: routing handoffs (Node)

`handoffs.md` holds two handoffs in the CLAUDE.md format. `route.mjs` shows how Atlas reads them:
- `Next: <agent-id> needs …` → Atlas **spawns that expert** with a task card holding just that need. Experts can't spawn or message each other.
- A failed test or "not run" → **not done**, so it's sent back to the same expert.
- `Interfaces:` anything but `none` → **interface review** with the owner (Forge for the protocol, Ledger for the schema, Sable for tokens, Alex for the
  color object) before anything merges.
- A complete handoff with green tests, no interface change and nothing in `Next` → **merge**.

Run: `node verify.mjs`. Sources: CLAUDE.md (handoff format, frozen interfaces); Claude Code *subagents* (chaining).

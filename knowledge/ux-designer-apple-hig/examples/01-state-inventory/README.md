# Example 01: the state inventory, as data that's checked (Node)

`states.json` lists every state the user can see: where it appears, the exact copy, the actions, the timeout and what follows it, and the live-region
announcement. `verify.mjs` turns Wren's rules into checks:
- **No infinite spinner:** every waiting state has `timeoutMs` and an `onTimeout` state that exists.
- **No dead end:** every error or blocked state has an action. Waiting never blocks the rest of the UI (HIG *Loading*).
- **Accessible:** every state change is announced (WCAG 4.1.3 status messages).
- **Copy:** no "we", no blame words, errors are full sentences with a next step (HIG *Writing*). Delete uses **Undo**, not a confirmation alert (HIG
  *Alerts*).

Loom implements from this file, and Vera can drive tests from it. Run: `node verify.mjs`.

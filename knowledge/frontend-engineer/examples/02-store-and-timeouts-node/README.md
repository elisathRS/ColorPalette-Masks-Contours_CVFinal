# Example 02: observable store, controller phases, timeouts everywhere (Node)

What good looks like (`store.js`):
- `createStore`: frozen state, `set(patch)`, `subscribe(fn)`. Only the controller writes.
- `withTimeout(promise, ms, code)`: every wait gets a deadline and a typed error code. The timer is cleared either way.
- `createController`: `decoding → extracting → saving → result | error`, with a deadline per phase. If saving times out, the colors stay on screen.
  A job superseded by a newer photo returns `stale` and never overwrites the UI.

Run: `node verify.mjs`. Sources: `docs/00-architecture.md` §3 and §5.5, CLAUDE.md ("Every wait in the UI has a timeout and an error state").

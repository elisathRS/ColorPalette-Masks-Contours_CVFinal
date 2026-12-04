# Controller, observable state, and the "no infinite spinner" rule

**Sources**
- Project: `docs/00-architecture.md` §1 (layers), §3 (flow), §5.5 (client timeouts); `CLAUDE.md` hard rules
- MDN `AbortSignal.timeout()`: https://developer.mozilla.org/en-US/docs/Web/API/AbortSignal/timeout_static
- MDN `EventTarget`: https://developer.mozilla.org/en-US/docs/Web/API/EventTarget

## Principles
- One small store: `get()`, `set(patch)`, `subscribe(fn)`. The controller is the **only** writer; views render from state.
- State is a finite set of named phases: `idle → decoding → waitingEngine → extracting → result | error`, plus library and storage phases.
  Every phase except `idle`, `result` and `error` has a **deadline**.
- `withTimeout(promise, ms, code)` wraps every wait (decode, engine ready, extract, DB open, camera permission). Expiry → `error` phase with a code
  and a retry action. Nothing can stay "loading" forever.
- Ignore late results: each job gets a token, and a finished job only applies if its token is still current (the user may have picked another photo).
- Verified by running: `examples/02-store-and-timeouts-node` (timeouts fire, stale results are dropped, subscribers see every phase in order).

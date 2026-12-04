# Example 03: transfer, watchdog, terminate + respawn (Chromium)

What good looks like (protocol v1 from `docs/00-architecture.md` §5):
- `extract` **transfers** `ImageData.data.buffer`: zero-copy, and the sender's buffer is detached afterwards (byteLength 0).
- `cv.kmeans` is synchronous and can't be cancelled, so `cv-client.js` gives every request a timer. On expiry it **`terminate()`s the worker,
  rejects every pending job, respawns**, and the next job works. `fake-engine.worker.js` simulates a stuck k-means with `for(;;){}`.
- The `cv-ready` wait has its own timeout, and a crashing worker script (`onerror`) rejects instead of hanging.
- Replies with an unknown `id` are dropped (stale after a restart).

The fake engine keeps the test fast and deterministic. The real `cv.worker.js` uses the same client (see `knowledge/opencvjs-expert/examples/02`).
Run: `node verify.mjs`. Sources: MDN *Using Web Workers*, `Worker.terminate()`, *Transferable objects*, `importScripts()`.

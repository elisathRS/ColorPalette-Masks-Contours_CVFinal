# Web Workers for the engine: create, message, transfer, terminate

**Sources**
- MDN *Using Web Workers*: https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Using_web_workers
- MDN `Worker()` constructor: https://developer.mozilla.org/en-US/docs/Web/API/Worker/Worker
- MDN `importScripts()`: https://developer.mozilla.org/en-US/docs/Web/API/WorkerGlobalScope/importScripts
- MDN `Worker.terminate()`: https://developer.mozilla.org/en-US/docs/Web/API/Worker/terminate
- MDN *Transferable objects*: https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Transferable_objects
- MDN *Structured clone algorithm*: https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Structured_clone_algorithm

## What the sources say
- Workers run script on a background thread: "you can't directly manipulate the DOM from inside a worker … But you can use a large number of
  items available under window, including WebSockets, and data storage mechanisms like IndexedDB".
- Messages are **copied** with the structured clone algorithm unless transferred. Structured clone can't copy functions or DOM nodes
  (`DataCloneError`).
- `importScripts()` "**synchronously** imports one or more scripts into the scope of a **classic** worker … the method cannot be used in module
  workers". Exceptions: `NetworkError` if served "without a `text/javascript` media (MIME) type"; `TypeError` in a module worker.
  It is an injection sink: restrict script origins with CSP.
- `terminate()` "immediately terminates the Worker. This does not offer the worker an opportunity to finish its operations; it is stopped at once."
- Transfer: `worker.postMessage(msg, [buffer])`. After the transfer the sender's buffer is detached (`byteLength` 0) and "any attempt to read or
  write … will throw" for typed arrays. Transferables include `ArrayBuffer`, `ImageBitmap`, `OffscreenCanvas`, `MessagePort`, `VideoFrame`.
- Errors inside the worker fire `error` on the `Worker` object (an `ErrorEvent`).

## Rules for this project (Forge owns them)
1. One long-lived **classic** worker (`new Worker('/cv.worker.js')`, no `type:'module'`), because opencv.js is loaded with `importScripts`.
2. Every request carries an `id`; every reply echoes it. Protocol: `docs/00-architecture.md` §5.
3. Send pixels by **transferring** `imageData.data.buffer`. Never send a view on the Wasm heap with its buffer in the transfer list.
4. **Watchdog:** each job has a timeout; on expiry `terminate()`, reject every pending job, respawn, and show an error state. Also time out the
   initial `cv-ready` wait (30 s).
5. `worker.onerror` rejects the ready promise and all pending jobs (no infinite spinner).
6. Jobs are serialized; stale results are dropped by `id`.

Verified by running: `examples/03-watchdog-and-transfer-chromium` (transfer detaches the sender's buffer; a hung worker is terminated and
respawned and the next job succeeds; a script error rejects instead of hanging).

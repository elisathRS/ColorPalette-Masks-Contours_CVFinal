---
name: web-worker-protocol
description: "Main-thread ⇄ Web Worker architecture and the versioned message protocol for the palette engine (extract/result/error, cv-ready, ping/pong, transfer of ImageData.buffer, watchdog, terminate+respawn). Use when editing cv.worker.js, js/compute/cv-client.js, protocol.js, or any code that posts messages to the engine."
---

# Web Worker architecture & message protocol (skill S4)

Canonical spec: `docs/00-architecture.md` §5. Background: `docs/02-webassembly-memory-and-workers.md` §3.

## Architecture
- One long-lived **classic** worker, `new Worker('/cv.worker.js')`, because it needs `importScripts` for the UMD opencv.js.
- Worker-side helpers live in `public/worker/*.js` (classic scripts). The main side is `js/compute/cv-client.js` (ES module).
- Constants are duplicated in `js/compute/protocol.js` and `worker/protocol.js`. A unit test asserts they are identical.

## Envelope
`{ v: 1, type, id?, ...payload }`. Reject unknown `v`/`type` with `error{code:'PROTOCOL'}`. Responses echo `id`.

| Direction | type | Payload |
|---|---|---|
| main→worker | `extract` | `id, width, height, buffer (RGBA, transferred), params:{k, colorSpace, attempts, alphaThreshold}` |
| main→worker | `ping` / `info` | `id` |
| worker→main | `cv-ready` / `cv-error` | `opencv, loadMs` / `message` |
| worker→main | `progress` | `id, stage` (between OpenCV calls only) |
| worker→main | `result` | `id, colors[{rgb,hex,share}], compactness, sampled, ms` |
| worker→main | `error` | `id, code: NOT_READY\|BAD_INPUT\|KMEANS_FAILED\|OOM\|PROTOCOL, message` |
| worker→main | `pong` / `info` | `id, heapBytes` / `id, build, heapBytes` |

## Rules
- Transfer the pixels: `postMessage(msg, [imageData.data.buffer])`. Send only downscaled images (≤ `maxSide`).
- Timeouts: `cv-ready` 30 s, `extract` 20 s, `ping` 2 s. On expiry: `terminate()`, reject all pending requests, respawn, show a toast.
- There is no `cancel` message (`cv.kmeans` is synchronous). Cancelling means terminate + respawn.
- One job at a time. Drop responses whose `id` is no longer pending.
- Results must be plain arrays and numbers (structured-cloneable), never heap views.
- Any protocol change goes into `docs/00-architecture.md` §5 and both `protocol.js` files in the same change.

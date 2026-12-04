# The `application/wasm` MIME type and JavaScript MIME for workers

**Sources**
- MDN *Common media types*: https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/MIME_types/Common_types
- MDN `instantiateStreaming()` (Exceptions): https://developer.mozilla.org/en-US/docs/WebAssembly/Reference/JavaScript_interface/instantiateStreaming_static
- MDN `X-Content-Type-Options`: https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/X-Content-Type-Options
- MDN `importScripts()` (Exceptions): https://developer.mozilla.org/en-US/docs/Web/API/WorkerGlobalScope/importScripts

## What the sources say
- Common types table: `.wasm` — "WebAssembly binary module" — **`application/wasm`**. `.js` — `text/javascript`. `.mjs` — `text/javascript`.
- `instantiateStreaming` / `compileStreaming` reject with a **`TypeError`** when the response MIME is not `application/wasm`.
- `importScripts` throws `NetworkError` when a script is served "without a `text/javascript` media (MIME) type or without one of the permitted
  legacy JavaScript MIME types" (e.g. `application/javascript`).
- `X-Content-Type-Options: nosniff` tells the browser to trust the declared type → a wrong type is never "guessed" into working.

## What it means for this project
| File | Must be served as | What breaks otherwise |
|---|---|---|
| `/vendor/opencv-4.13.0/opencv.js` | `text/javascript` (or `application/javascript`) | `importScripts` → `NetworkError` → `cv-error` |
| `/cv.worker.js` | JavaScript type | Worker fails to start → `error` event |
| `*.wasm` (only if we ever use a split build) | `application/wasm` | `instantiateStreaming` → `TypeError` (slow fallback) |

Netlify serves `.js` and `.wasm` with correct types by default. Don't override `Content-Type` in `_headers` unless a check proves it wrong.
Post-deploy check: `curl -sI https://<site>/vendor/opencv-4.13.0/opencv.js | grep -i content-type`.

Verified by running: `examples/02-streaming-mime-chromium` (TypeError with `application/octet-stream`, success with `application/wasm`).

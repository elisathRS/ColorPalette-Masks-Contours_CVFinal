# Example 02: `instantiateStreaming` and the `application/wasm` MIME type (Chromium)

What good looks like:
- The same `.wasm` bytes are served twice: as `application/wasm` (streaming compile works) and as `application/octet-stream`
  (`instantiateStreaming` and `compileStreaming` reject with **`TypeError`**, exactly as MDN says).
- `load-wasm.js` streams first and falls back to `arrayBuffer()` + `WebAssembly.instantiate()` **only on `TypeError`**, with a console
  warning. Real failures (`CompileError`, `LinkError`) still surface.
- For this project: opencv.js 4.13.0 embeds its wasm, so it never fetches a `.wasm`. This matters if we switch to a split build. The fix there is
  the server's `Content-Type`, not the fallback.

Run: `node verify.mjs` (needs `npm install` in `knowledge/_verify`). Sources: MDN `instantiateStreaming()`, `compileStreaming()`,
*Loading and running WebAssembly code*, *Common media types*.

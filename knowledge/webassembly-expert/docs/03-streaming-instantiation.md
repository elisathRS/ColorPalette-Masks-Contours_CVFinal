# Loading Wasm: `instantiateStreaming`, `compileStreaming`, `instantiate`

**Sources**
- MDN *Loading and running WebAssembly code*: https://developer.mozilla.org/en-US/docs/WebAssembly/Guides/Loading_and_running
- MDN `WebAssembly.instantiateStreaming()`: https://developer.mozilla.org/en-US/docs/WebAssembly/Reference/JavaScript_interface/instantiateStreaming_static
- MDN `WebAssembly.compileStreaming()`: https://developer.mozilla.org/en-US/docs/WebAssembly/Reference/JavaScript_interface/compileStreaming_static
- MDN `WebAssembly.instantiate()`: https://developer.mozilla.org/en-US/docs/WebAssembly/Reference/JavaScript_interface/instantiate_static
- MDN CSP `script-src` (`'wasm-unsafe-eval'`): https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/script-src

## What the sources say
- `instantiateStreaming` "compiles and instantiates a WebAssembly module directly from a streamed underlying source. This is **the most
  efficient, optimized way to load Wasm code**."
- The older `compile`/`instantiate` "require you to create an `ArrayBuffer` … The newer `compileStreaming` / `instantiateStreaming` methods are a
  lot more efficient — they perform their actions directly on the raw stream of bytes coming from the network".
- Result: `{ module, instance }`. "This `Module` can be instantiated again or shared via `postMessage()`."
- Exceptions: wrong argument types → `TypeError`; "**If the response has an incorrect MIME type (instead of `application/wasm`), the promise
  rejects with a `TypeError`**"; failures → `CompileError`, `LinkError` or `RuntimeError`. Missing imports → `LinkError`.
- "For this to work, `.wasm` files should be returned with an `application/wasm` MIME type by the server."
- "Webpages that have strict Content Security Policy (CSP) might block WebAssembly from compiling and executing modules" → allow it with
  `script-src 'self' 'wasm-unsafe-eval'`.
- Fallback when the MIME type can't be controlled: `fetch(url).then(r => r.arrayBuffer()).then(b => WebAssembly.instantiate(b, imports))`.

## What it means for this project
- opencv.js 4.13.0 **embeds** its wasm, so it decodes base64 and uses `WebAssembly.instantiate(bytes)` internally: no `.wasm` request and no
  MIME requirement. It is still compiled under CSP, and **verified in Chromium**: its embind glue also calls `new Function`, so
  the worker's CSP needs `'unsafe-eval'` (which includes Wasm compilation). `'wasm-unsafe-eval'` alone leaves OpenCV stuck before `cv-ready`. The page itself
  stays eval-free. See `knowledge/netlify-deploy-engineer/docs/03-csp-and-security-headers.md`.
- If the team ever switches to a split build (`opencv.js` + `opencv_js.wasm`), the `.wasm` **must** be served as `application/wasm`, or
  streaming fails and Emscripten falls back to the slower ArrayBuffer path (with a console warning).
- Verified by running: `examples/02-streaming-mime-chromium` serves the same bytes with `application/wasm` (works) and with
  `application/octet-stream` (`TypeError`), and shows the `arrayBuffer()` fallback works with either.

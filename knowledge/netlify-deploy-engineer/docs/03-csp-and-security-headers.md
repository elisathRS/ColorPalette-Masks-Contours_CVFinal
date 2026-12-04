# Content-Security-Policy, Permissions-Policy, nosniff, and what opencv.js really needs

**Sources**
- MDN `Content-Security-Policy`: https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy
- MDN CSP `script-src` (`'unsafe-eval'`, `'wasm-unsafe-eval'`): https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/script-src
- MDN `Permissions-Policy`: https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Permissions-Policy
- MDN `X-Content-Type-Options`: https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/X-Content-Type-Options

## What MDN says
- `worker-src` "Specifies valid sources for `Worker`, `SharedWorker`, or `ServiceWorker` scripts". `default-src` is the fallback for other fetch directives.
- "If a page has a CSP header and `'wasm-unsafe-eval'` isn't specified in the `script-src` directive, WebAssembly is blocked from loading and executing".
  "`'wasm-unsafe-eval'` is more specific than `'unsafe-eval'`, which permits both compilation (and instantiation) of WebAssembly and, for example, the use
  of the `eval` operation in JavaScript. If the `'unsafe-eval'` source keyword is used, then this overrides any occurrence of `'wasm-unsafe-eval'`".
- Permissions-Policy `camera`: "Controls whether the current document is allowed to use video input devices. The Promise returned by `getUserMedia()`
  will reject with a `NotAllowedError`" if not allowed. Syntax: `Permissions-Policy: camera=(self), microphone=()`.
- `nosniff`: "For requests with a destination of `script` or `style`, the browser blocks the response if the MIME type doesn't match".

## Verified by running (examples/02-opencv-under-csp, official opencv.js 4.13.0, Chromium)
- With `script-src 'self' 'wasm-unsafe-eval'`, OpenCV **never becomes ready**: "Evaluating a string as JavaScript violates the following Content Security
  Policy directive because 'unsafe-eval' is not an allowed source of script". The cause is embind's `createNamedFunction`, which calls `new Function(...)`.
- A **dedicated worker enforces the CSP delivered with its own script**, so the fix is scoped:
  - page (`/`, `/index.html`): `script-src 'self'`, with no eval at all (checked: `new Function` throws on the page);
  - worker (`/cv.worker.js`): `default-src 'none'; script-src 'self' 'unsafe-eval'`. `connect-src data:` is **not** needed.
- The alternative is a custom build with Emscripten's `-s DYNAMIC_EXECUTION=0`, which removes `new Function` from embind. Then the worker could use
  `'wasm-unsafe-eval'`. This is not tested here; it's a build change owned by Iris and Forge.

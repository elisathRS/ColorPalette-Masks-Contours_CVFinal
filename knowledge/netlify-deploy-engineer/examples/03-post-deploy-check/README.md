# Example 03: post-deploy check script (Node, run against a local simulation)

What good looks like (`check-deploy.mjs`, no dependencies):
- Run after every deploy: `node check-deploy.mjs https://<site>.netlify.app`. It exits 1 on any failure.
- Checks what actually breaks this app in production: the page CSP (no eval) and the worker CSP (`'unsafe-eval'`); a JavaScript MIME type for the
  worker and for opencv.js (otherwise `importScripts` throws); the **full 10,964,323-byte** opencv.js; immutable caching for `/vendor/opencv-4.13.0/*`;
  revalidation for the page; `nosniff`; `camera=(self)`; and a **real 404** for a wrong OpenCV path (no SPA catch-all).
- Reports which compression Netlify applied (info only: `Content-Encoding` is set by Netlify).
- `verify.mjs` runs it against a local server that applies `../01-headers-file-checked/_headers`. It passes there and catches a deploy without `_headers`.

The live Netlify behavior (compression, the edge serving the 11 MB file) still has to be confirmed on the first real deploy with this same script.
Sources: Netlify *Custom headers*, *Caching overview*, *Create deploys*; MDN `X-Content-Type-Options`, `importScripts()` (MIME), CSP.

---
name: static-site-security
description: "Security and privacy for a browser-only static site: HTTPS-only APIs, strict page Content-Security-Policy plus a worker-only CSP with 'unsafe-eval' that opencv.js 4.13.0 needs, nothing third-party, Permissions-Policy for the camera, nosniff, no secrets, images never leave the device. Use when editing headers, adding any external resource, or reviewing privacy claims."
---

# Static-site security & privacy (skill S19)

## Principles
- **No servers, no API keys, no secrets** in the repo or the bundle. Nothing to authenticate.
- **Privacy by design:** photos and palettes never leave the device. No analytics or third-party scripts, fonts or CDNs.
- HTTPS everywhere (Netlify default). `getUserMedia` and `navigator.storage.persist()` require it.

## Headers (verified file: `knowledge/netlify-deploy-engineer/examples/01-headers-file-checked/_headers`)
```
# page documents only: / and /index.html (NOT /*, so policies never stack)
Content-Security-Policy: default-src 'self'; script-src 'self'; worker-src 'self'; img-src 'self' blob: data:; media-src 'self' blob: mediastream:; style-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'none'; frame-ancestors 'none'
# /cv.worker.js only
Content-Security-Policy: default-src 'none'; script-src 'self' 'unsafe-eval'
# /* (everything)
Permissions-Policy: camera=(self), microphone=(), geolocation=()
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
```
- **Verified in Chromium:** the official opencv.js 4.13.0 calls `new Function` (embind `createNamedFunction`), so with only `'wasm-unsafe-eval'` it
  never reaches `cv-ready`. A dedicated worker enforces the CSP sent with its own script, so `'unsafe-eval'` is granted to `/cv.worker.js` only and the
  page stays eval-free. `connect-src data:` is not needed. A custom build with `-s DYNAMIC_EXECUTION=0` could drop `'unsafe-eval'` (untested).
- No inline scripts or styles (keeps the CSP strict).

## Review checklist
- [ ] No new third-party origin in HTML, CSS, JS or headers.
- [ ] No `eval` / `new Function` in app code.
- [ ] Imported JSON is validated (shape and `schema` field) before writing to IndexedDB. Rendered text uses `textContent`, never `innerHTML`.

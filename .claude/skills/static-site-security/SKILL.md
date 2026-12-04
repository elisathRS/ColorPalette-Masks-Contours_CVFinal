---
name: static-site-security
description: "Security and privacy for a browser-only static site: HTTPS-only APIs, Content-Security-Policy that allows the worker and self-hosted opencv.js (wasm-unsafe-eval) and nothing third-party, Permissions-Policy for the camera, nosniff, no secrets, images never leave the device. Use when editing headers, adding any external resource, or reviewing privacy claims."
---

# Static-site security & privacy (skill S19)

## Principles
- **No servers, no API keys, no secrets** in the repo or the bundle. Nothing to authenticate.
- **Privacy by design:** photos and palettes never leave the device. No analytics or third-party scripts, fonts or CDNs.
- HTTPS everywhere (Netlify default). `getUserMedia` and `navigator.storage.persist()` require it.

## Headers (add to `public/_headers` under `/*`, coordinate with `netlify-static-deploy`)
```
Content-Security-Policy: default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; img-src 'self' blob: data:; media-src 'self' blob: mediastream:; style-src 'self'; connect-src 'self' data:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'
Permissions-Policy: camera=(self), microphone=(), geolocation=()
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
```
- `'wasm-unsafe-eval'` is needed to compile WebAssembly under CSP. The single-file build decodes its wasm from a `data:` URI,
  so keep `connect-src data:`. **Verify in Chrome** that `cv-ready` arrives with the CSP on before shipping. Loosen only the directive that fails, and document why.
- No inline scripts or styles (keeps the CSP strict).

## Review checklist
- [ ] No new third-party origin in HTML, CSS, JS or headers.
- [ ] No `eval` / `new Function` in app code.
- [ ] Imported JSON is validated (shape and `schema` field) before writing to IndexedDB. Rendered text uses `textContent`, never `innerHTML`.

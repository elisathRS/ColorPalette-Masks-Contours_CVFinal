---
name: netlify-static-deploy
description: "Deploying the app to Netlify as a static site: publish dir public/, _headers and netlify.toml [[headers]] syntax, edge vs browser caching defaults, immutable caching of /vendor/opencv-4.13.0/*, application/wasm for split builds, no SPA catch-all, post-deploy curl checks. Use when editing netlify.toml or public/_headers, upgrading opencv.js, or verifying a deploy."
---

# Netlify static deployment (skill S18)

Source of truth: `docs/04-netlify-deployment.md`.

## Facts (Netlify docs)
- `_headers` lives in the **publish directory**: a path line, then indented `Name: value` lines. `#` starts a comment. Wildcards `*` and `:placeholder` are allowed.
  Alternatively, use `[[headers]]` with `for` and `[headers.values]` in `netlify.toml`. Headers apply to every deploy context.
- Static assets are cached at the edge and **invalidated on every deploy**. The browser default is `Cache-Control: public, max-age=0, must-revalidate`.
- Netlify sets `Content-Encoding` and `Content-Length` itself (custom values are ignored).
- Deploys are atomic. Files are uploaded by SHA1, so an unchanged opencv.js isn't re-uploaded.

## Required config
Use the verified file `knowledge/netlify-deploy-engineer/examples/01-headers-file-checked/_headers` as `public/_headers`. It contains:
- `/vendor/opencv-4.13.0/*` → `Cache-Control: public, max-age=31536000, immutable`
- `/`, `/index.html`, `/cv.worker.js`, `/js/*` → `Cache-Control: public, max-age=0, must-revalidate` (`/` needs its own rule)
- a strict page CSP on `/` and `/index.html`; `/cv.worker.js` → `Content-Security-Policy: default-src 'none'; script-src 'self' 'unsafe-eval'`
  (opencv.js 4.13.0 uses `new Function`, verified). Never put CSP on `/*`, because two policies stack.
- `/*` → `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(self), microphone=(), geolocation=()`
- A split build (separate `.wasm`) would also need `Content-Type: application/wasm` for it.
Run `node knowledge/netlify-deploy-engineer/examples/03-post-deploy-check/check-deploy.mjs https://<site>` after every deploy.
`netlify.toml`: `[build] publish = "public"` (no build command needed).

## Rules
- **Never** add a SPA catch-all (`/* /index.html 200`). A wrong opencv.js path would return HTML and break `importScripts`.
- **Never** overwrite a file under an immutable path. Upgrading OpenCV means adding `vendor/opencv-X.Y.Z/` and changing `OPENCV_URL` in `js/app/config.js`.
- No COOP/COEP unless a threaded build is adopted.
- Don't hot-link docs.opencv.org.

## Post-deploy checklist
```bash
curl -sI https://SITE.netlify.app/vendor/opencv-4.13.0/opencv.js   # 200, application/javascript, immutable
curl -sI https://SITE.netlify.app/index.html                       # max-age=0, must-revalidate
```
Also check that the second visit shows opencv.js from disk cache in DevTools → Network, and that the camera works over HTTPS.

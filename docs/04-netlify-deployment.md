# 04 · Deploying on Netlify (static site): serving opencv.js and its WebAssembly

> Requirement: the app **must** be deployed on Netlify as a static site, with no server code. Everything,
> OpenCV included, runs in the browser. This file covers file size, MIME types, caching headers and
> the configuration files.

## 1. What gets deployed

```
publish dir (e.g. dist/ or public/)
├── index.html
├── app.js / app.css            (hashed names if a bundler is used: app.3f9c1.js)
├── cv.worker.js                (classic worker, loads OpenCV)
├── vendor/opencv-4.13.0/
│   └── opencv.js               (10,964,323 bytes, wasm embedded as base64; pinned copy)
├── _headers                    (or use netlify.toml [[headers]])
└── netlify.toml                (optional; build + headers)
```

- **The opencv.js file.** The hosted 4.13.0 build is single-file. The 8,053,876-byte wasm is
  base64-encoded inside a 10.96 MB `.js`, so **there is no separate `.wasm` to serve** and no
  `application/wasm` requirement. If the team builds its own with `--disable_single_file` (smaller total),
  it gets `opencv.js` + `opencv_js.wasm`, and the `.wasm` **must** be served as `application/wasm`,
  because `WebAssembly.instantiateStreaming` "rejects with a TypeError" on the wrong MIME type
  (MDN). Emscripten generally falls back to a slower array-buffer path, but don't rely on that.
- **Compression.** `Content-Encoding` and `Content-Length` are on Netlify's list of headers that
  "Netlify's web servers need to set", and custom values are ignored. Compression is up to Netlify's
  CDN. With gzip -9 the file shrinks from 10.96 MB to ≈ 3.54 MB. Verify after deploy:
  `curl -sI -H 'Accept-Encoding: br, gzip' https://<site>/vendor/opencv-4.13.0/opencv.js`.
- **File size.** The Netlify pages reviewed (headers, caching, create-deploys, API) state **no per-file
  size limit** that an 11 MB static asset would hit. The documented deploy limits are API-specific: 25,000
  files per ZIP deploy, API deploys 3/min and 100/day. *Unverified:* confirm on the first real deploy that
  the file is served with `200` and the full length (see §5 checklist).
- **Deploy methods** (*Create deploys*): Git-connected continuous deployment (recommended: push to
  `main` → deploy), Netlify CLI (`netlify deploy --prod`, or `--allow-anonymous` for a claimable test
  deploy), or drag-and-drop to Netlify Drop. Deploys are **atomic**: "your site is never in an
  inconsistent state where some files are being uploaded". Files are uploaded by SHA1 digest, so an
  unchanged `opencv.js` is **not re-uploaded** on later deploys.

## 2. Netlify caching defaults (*Caching overview*)

- "Static asset responses on Netlify are cached on Netlify's global edge nodes and **automatically
  invalidated whenever a deploy changes the content** … we treat static asset responses as fresh
  for up to one year and ignore any attempts to set cache control headers with a shorter max-age."
  (That is the **edge/CDN** cache.)
- Defaults when you set nothing, for static assets:
  - `Netlify-CDN-Cache-Control: public, s-maxage=31536000, must-revalidate`
  - `Cache-Control: public, max-age=0, must-revalidate` (**browser** cache)
- With `max-age=0, must-revalidate` the browser **revalidates on every visit** (ETag → usually a
  `304`, cheap), so a new deploy is picked up immediately. That's ideal for `index.html`, `app.js` and
  `cv.worker.js`. For an 11 MB file that never changes, add a long immutable cache instead
  (§3), under a **versioned path**.

## 3. Recommended `_headers` (place in the publish directory)

> **Superseded by the verified file** `knowledge/netlify-deploy-engineer/examples/01-headers-file-checked/_headers`. It adds the CSP: a strict
> page policy on `/` and `/index.html`, and `script-src 'self' 'unsafe-eval'` for `/cv.worker.js` only, because opencv.js 4.13.0 calls `new Function`
> (embind). Proven in Chromium by `examples/02-opencv-under-csp`. It also sets `Cache-Control` on `/` itself, not just `/index.html`.

```
# OpenCV: never changes for a given version → cache forever in the browser.
/vendor/opencv-4.13.0/*
  Cache-Control: public, max-age=31536000, immutable
  Content-Type: application/javascript; charset=utf-8
  X-Content-Type-Options: nosniff

# Only needed if a non-single-file build (separate .wasm) is ever used:
/vendor/*/*.wasm
  Content-Type: application/wasm
  Cache-Control: public, max-age=31536000, immutable

# App shell & worker: keep Netlify's revalidate-every-time default (shown explicitly)
/index.html
  Cache-Control: public, max-age=0, must-revalidate
/cv.worker.js
  Cache-Control: public, max-age=0, must-revalidate

# General hardening (no third-party origins are needed: everything is self-hosted)
/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(self), microphone=()
```

Equivalent `netlify.toml`:

```toml
[build]
  publish = "dist"          # or "public" for a no-build static site
  # command = "npm run build"   # omit for a plain static folder

[[headers]]
  for = "/vendor/opencv-4.13.0/*"
  [headers.values]
    Cache-Control = "public, max-age=31536000, immutable"
    Content-Type = "application/javascript; charset=utf-8"

[[headers]]
  for = "/*"
  [headers.values]
    X-Content-Type-Options = "nosniff"
    Permissions-Policy = "camera=(self), microphone=()"
```

Syntax rules (Netlify *Custom headers*): in `_headers`, a path line, then indented `Name: value` lines.
`#` starts a comment, header names are case-insensitive, and `*` wildcards and `:placeholders` are allowed
(not both in one path segment). In `netlify.toml`, use `[[headers]]` with `for` and `[headers.values]`.
Headers are global for all deploy contexts. Custom headers don't apply to proxied or function responses
(we have none). If a build tool strips files starting with `_`, make sure `_headers` ends up in the publish dir.

**Upgrading OpenCV:** add `vendor/opencv-4.14.0/opencv.js` and change the one `importScripts` URL.
Never overwrite the file in place under an `immutable` path, because browsers would keep the old copy for a year.

## 4. Things to avoid

- **No SPA catch-all rewrite** (`/* /index.html 200`). This app has a single page and needs none. With a
  catch-all, a typo in the opencv.js path returns `index.html` with status 200. `importScripts` then
  fails with a confusing `SyntaxError: Unexpected token '<'`, or the loader waits forever.
- **No COOP/COEP headers** unless we move to a threaded OpenCV build. The hosted 4.13.0 build is
  `USE_PTHREADS=0` (see [02](02-webassembly-memory-and-workers.md) §3.3).
- **Don't hot-link `docs.opencv.org/…/opencv.js`.** You can't control its caching or availability,
  its HTML is behind a bot challenge, and the app must work from Netlify alone.
- **Service worker (optional, later).** A SW could pre-cache opencv.js for offline use, but a stale or
  broken SW is a classic "app hangs or shows an old version" cause. If added, version its cache and
  document the "Unregister / Bypass for network" fix (see 05).
- **Origins.** Deploy previews (`deploy-preview-N--site.netlify.app`) and production are different origins,
  so each has its own IndexedDB library. Test data doesn't leak, but it also doesn't carry over.

## 5. Post-deploy verification checklist

```bash
curl -sI https://SITE.netlify.app/vendor/opencv-4.13.0/opencv.js
```

Expect: `HTTP/2 200`, `content-type: application/javascript…`,
`cache-control: public, max-age=31536000, immutable`, and `content-length: 10964323` (or a compressed transfer).

```bash
curl -sI https://SITE.netlify.app/index.html
```

Expect: `cache-control: public, max-age=0, must-revalidate`.

Also check:
- In Chrome DevTools → Network, the second load shows opencv.js `(disk cache)` or `(memory cache)`.
- The page is on HTTPS (needed for `getUserMedia` and `navigator.storage.persist()`).

## Sources

- Netlify docs: *Custom headers* (`/routing/headers/`), *Caching overview* (`/platform/caching/`),
  *Create deploys* (`/deploy/create-deploys`), *Get started with the Netlify API* (atomic deploys, digests,
  limits), *Redirects and rewrites* (`/routing/redirects/`), *File-based configuration*.
- MDN `WebAssembly.instantiateStreaming()` (MIME requirement), `SharedArrayBuffer` (cross-origin isolation).
- OpenCV 4.13.0 *Build OpenCV.js* (single-file vs `--disable_single_file`), hosted `opencv.js` (size measured 2026-12-04).

# Example 01: `_headers` + `netlify.toml`, checked rule by rule (Node)

What good looks like:
- `_headers`: immutable caching only for the versioned `/vendor/opencv-4.13.0/*`; revalidate for the shell, modules and worker; a **strict page CSP**
  on `/` and `/index.html` (no eval); a **separate worker CSP** on `/cv.worker.js` with `'unsafe-eval'`, which the official opencv.js needs
  (proved in example 02); `nosniff`, `Permissions-Policy: camera=(self)` and `Referrer-Policy` for everything.
- No header is set by two rules that match the same URL. Two CSP headers would both be enforced, so the strictest one would win and break OpenCV.
- `netlify.toml`: `publish = "public"`, no build command, **no redirects** (no SPA catch-all), and headers kept in one place.
- `verify.mjs` parses the file with Netlify's syntax (path line, indented `Name: value`, `#` comments, `*` wildcard), computes the headers for each
  URL, and fetches one through the local simulator.

Copy `_headers` to `public/_headers` and `netlify.toml` to the repo root. Run: `node verify.mjs`.
Sources: Netlify *Custom headers*, *Caching overview*, *File-based configuration*, *Redirects*; MDN CSP, `Cache-Control`, `Permissions-Policy`.

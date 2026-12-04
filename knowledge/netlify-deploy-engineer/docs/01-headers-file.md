# Netlify custom headers: `_headers` and `netlify.toml`

**Sources**
- Netlify *Custom headers*: https://docs.netlify.com/routing/headers/
- Netlify *File-based configuration*: https://docs.netlify.com/build/configure-builds/file-based-configuration/

## What Netlify says
- Two ways: a `_headers` file in the publish directory, or `[[headers]]` tables in `netlify.toml`.
- `_headers` syntax: "you can specify one or several URL paths with their additional headers indented below them: Any line beginning with `#` will be
  ignored as a comment. Header field names are case insensitive. Paths can contain wildcards and placeholders."
- Limitation: "Custom headers apply only to files Netlify serves from our own backing store." Proxied content and functions are excluded (we have neither).
- Some headers are set by Netlify itself and custom values are ignored (e.g. `Content-Encoding`, `Content-Length`; see docs/04 §1).

## Rules for this project
- One source of truth: `public/_headers`. `netlify.toml` only sets `publish = "public"`.
- **Never let two matching rules set the same header for a URL.** For CSP that would mean two policies, and the browser enforces both, so put CSP only on
  the document paths (`/`, `/index.html`) and the worker (`/cv.worker.js`), never on `/*`.
- `/` needs its own rules: a rule for `/index.html` doesn't apply when the user loads `/` (found by `examples/03`).
- The production file is `examples/01-headers-file-checked/_headers`, checked rule by rule and proven in Chromium by `examples/02`.

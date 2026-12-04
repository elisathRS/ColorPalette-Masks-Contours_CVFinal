// Shared helpers for knowledge/*/examples/*/verify.mjs
// - serve(): tiny static server (with optional Netlify-style _headers rules and URL→file mounts)
// - browser(): Playwright Chromium (pre-installed, pinned 1.63.0)
// - opencvPath(): where the official opencv.js 4.13.0 lives (env OPENCV_JS or public/vendor/...)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

export const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.mjs': 'application/javascript',
  '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.wasm': 'application/wasm', '.svg': 'image/svg+xml' };

/** Parse a Netlify `_headers` file: path line, then indented "Name: value" lines; '#' comments. */
export function parseHeadersFile(text) {
  const rules = []; let cur = null;
  for (const raw of text.split('\n')) {
    const line = raw.replace(/\s+$/, '');
    if (!line.trim() || line.trim().startsWith('#')) continue;
    if (!/^\s/.test(line)) { cur = { pattern: line.trim(), headers: [] }; rules.push(cur); continue; }
    const i = line.indexOf(':'); if (!cur || i < 0) throw new Error('Bad _headers line: ' + line);
    cur.headers.push([line.slice(0, i).trim(), line.slice(i + 1).trim()]);
  }
  return rules;
}
/** Netlify-style path match: '*' matches anything (including '/'), ':name' one segment. */
export function matchPath(pattern, url) {
  const re = '^' + pattern.split('*').map(p => p.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/:[A-Za-z_]\w*/g, '[^/]+')).join('.*') + '$';
  return new RegExp(re).test(url);
}

export async function serve({ root, mounts = {}, headersFile, extraHeaders = () => ({}), types = {} } = {}) {
  const rules = headersFile ? parseHeadersFile(fs.readFileSync(headersFile, 'utf8')) : [];
  const srv = http.createServer((req, res) => {
    const url = decodeURIComponent(req.url.split('?')[0]);
    const file = mounts[url] ?? path.join(root, url === '/' ? '/index.html' : url);
    fs.readFile(file, (err, body) => {
      if (err) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('not found'); }
      const h = { 'Content-Type': types[url] ?? TYPES[path.extname(file)] ?? 'application/octet-stream' };
      for (const r of rules) if (matchPath(r.pattern, url)) for (const [k, v] of r.headers) {
        const key = Object.keys(h).find(x => x.toLowerCase() === k.toLowerCase()) ?? k;
        h[key] = h[key] && key.toLowerCase() !== 'content-type' ? h[key] + ', ' + v : v;
      }
      Object.assign(h, extraHeaders(url));
      res.writeHead(200, h); res.end(body);
    });
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${srv.address().port}`, close: () => new Promise(r => srv.close(r)) };
}

export async function browser(opts = {}) { return chromium.launch(opts); }

export function opencvPath() {
  const candidates = [process.env.OPENCV_JS, path.join(REPO, 'public/vendor/opencv-4.13.0/opencv.js')].filter(Boolean);
  const found = candidates.find(p => fs.existsSync(p));
  if (!found) { console.log('SKIP: opencv.js not found. Download it:\n  curl -o public/vendor/opencv-4.13.0/opencv.js https://docs.opencv.org/4.13.0/opencv.js\nor set OPENCV_JS=/path/to/opencv.js'); process.exit(0); }
  return found;
}

let failures = 0;
export function check(cond, msg) { console.log((cond ? 'PASS ' : 'FAIL ') + msg); if (!cond) { failures++; process.exitCode = 1; } }
export function done() { console.log(failures ? `${failures} check(s) failed` : 'ALL CHECKS PASSED'); }

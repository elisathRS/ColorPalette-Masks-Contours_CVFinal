import fs from 'node:fs';
import { parseHeadersFile, matchPath, serve, check, done } from '../../../_verify/lib.mjs';
const text = fs.readFileSync('_headers', 'utf8');
const rules = parseHeadersFile(text);
console.log(rules.map(r => `${r.pattern} (${r.headers.length})`).join(' · '));
check(rules.length >= 6 && rules.every(r => r.pattern.startsWith('/') && r.headers.length > 0), '_headers parses: every path line has indented headers');

// What each URL ends up with, the way Netlify applies every matching rule
const headersFor = (url) => rules.filter(r => matchPath(r.pattern, url)).flatMap(r => r.headers);
const urls = ['/', '/index.html', '/cv.worker.js', '/js/main.js', '/vendor/opencv-4.13.0/opencv.js', '/css/app.css'];
for (const u of urls) {
  const names = headersFor(u).map(([k]) => k.toLowerCase());
  const dupes = names.filter((n, i) => names.indexOf(n) !== i);
  check(dupes.length === 0, `${u}: no header set by two matching rules (${dupes.join() || 'ok'})`);
}
const get = (u, h) => headersFor(u).find(([k]) => k.toLowerCase() === h.toLowerCase())?.[1];
check(get('/vendor/opencv-4.13.0/opencv.js', 'Cache-Control') === 'public, max-age=31536000, immutable', 'opencv.js: cached a year, immutable');
check(['/', '/index.html', '/cv.worker.js', '/js/main.js'].every(u => /must-revalidate/.test(get(u, 'Cache-Control'))), 'shell (/ and /index.html), modules and worker revalidate on every load');
check(!/unsafe-eval/.test(get('/', 'Content-Security-Policy')) && get('/', 'Content-Security-Policy') === get('/index.html', 'Content-Security-Policy'), 'page CSP: no eval, same on / and /index.html');
check(/'unsafe-eval'/.test(get('/cv.worker.js', 'Content-Security-Policy')), "worker CSP grants 'unsafe-eval' to the worker only");
check(!get('/vendor/opencv-4.13.0/opencv.js', 'Content-Security-Policy'), 'no CSP on non-document, non-worker files (it would be ignored anyway)');
check(urls.every(u => get(u, 'X-Content-Type-Options') === 'nosniff'), 'nosniff everywhere');
check(get('/', 'Permissions-Policy').includes('camera=(self)'), 'camera allowed for our origin only (getUserMedia works)');
check(!/https?:\/\//.test(text), 'no third-party origin anywhere in the headers');
const toml = fs.readFileSync('netlify.toml', 'utf8');
check(/publish = "public"/.test(toml) && !/^\s*\[\[redirects\]\]/m.test(toml) && !/^\s*\[\[headers\]\]/m.test(toml), 'netlify.toml: publish=public, no redirects, no second source of headers');

// Served for real by the local simulator: response headers match
const srv = await serve({ root: '.', headersFile: '_headers', mounts: { '/vendor/opencv-4.13.0/opencv.js': '_headers', '/cv.worker.js': '_headers', '/index.html': '_headers' } });
const r = await fetch(srv.url + '/vendor/opencv-4.13.0/opencv.js');
check(r.headers.get('cache-control') === 'public, max-age=31536000, immutable', 'served response carries the immutable Cache-Control');
await srv.close(); done();

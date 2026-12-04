#!/usr/bin/env node
// Post-deploy smoke check for the Netlify site: node check-deploy.mjs https://<site>.netlify.app
// Exits 1 on any failure. No dependencies (Node 18+ fetch).
const base = (process.argv[2] || '').replace(/\/$/, '');
if (!/^https?:\/\//.test(base)) { console.error('usage: node check-deploy.mjs https://<site>'); process.exit(2); }
const OPENCV = '/vendor/opencv-4.13.0/opencv.js', OPENCV_BYTES = Number(process.env.OPENCV_BYTES || 10964323);
let failed = 0; const ok = (c, m) => { console.log(`${c ? 'PASS' : 'FAIL'} ${m}`); if (!c) failed++; };
const head = (p, h = {}) => fetch(base + p, { method: 'GET', headers: { 'accept-encoding': 'identity', ...h } });

const home = await head('/');
const csp = home.headers.get('content-security-policy') || '';
ok(home.status === 200 && /text\/html/.test(home.headers.get('content-type')), '/ → 200 text/html');
ok(csp.includes("script-src 'self'") && !csp.includes('unsafe-eval'), 'page CSP present and without unsafe-eval');
ok(home.headers.get('x-content-type-options') === 'nosniff', 'nosniff on the page');
ok(/camera=\(self\)/.test(home.headers.get('permissions-policy') || ''), 'Permissions-Policy allows camera for self');
ok(/must-revalidate|max-age=0/.test(home.headers.get('cache-control') || ''), 'page revalidates (new deploys show up immediately)');

const w = await head('/cv.worker.js');
ok(w.status === 200 && /javascript/.test(w.headers.get('content-type')), 'worker → 200 JavaScript');
ok(/'unsafe-eval'/.test(w.headers.get('content-security-policy') || ''), "worker CSP grants 'unsafe-eval' (needed by opencv.js 4.13.0)");

const cv = await head(OPENCV);
const body = new Uint8Array(await cv.arrayBuffer());
ok(cv.status === 200 && /javascript/.test(cv.headers.get('content-type')), 'opencv.js → 200 JavaScript MIME (importScripts needs it)');
ok(body.length === OPENCV_BYTES, `opencv.js full length ${body.length} === ${OPENCV_BYTES}`);
ok(/max-age=31536000/.test(cv.headers.get('cache-control') || '') && /immutable/.test(cv.headers.get('cache-control') || ''), 'opencv.js immutable for a year');
const gz = await fetch(base + OPENCV, { headers: { 'accept-encoding': 'br, gzip' } });
console.log(`info: opencv.js content-encoding with br/gzip accepted: ${gz.headers.get('content-encoding') || 'none'}`); await gz.arrayBuffer();

const missing = await head('/vendor/opencv-4.12.0/opencv.js');
ok(missing.status === 404, 'a wrong OpenCV path is a real 404 (no SPA catch-all)');
console.log(failed ? `${failed} check(s) failed` : 'DEPLOY OK'); process.exit(failed ? 1 : 0);

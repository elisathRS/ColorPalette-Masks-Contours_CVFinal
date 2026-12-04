import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { serve, browser, check, done, opencvPath } from '../../../_verify/lib.mjs';
const PROD = fs.readFileSync('../01-headers-file-checked/_headers', 'utf8');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'csp-'));
const variant = (name, text) => { const f = path.join(tmp, name); fs.writeFileSync(f, text); return f; };
const SKILL_CSP = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; img-src 'self' blob: data:; media-src 'self' blob: mediastream:; style-src 'self'; connect-src 'self' data:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'";
const variants = {
  production: variant('prod', PROD),
  // The first draft: one CSP on /* with only 'wasm-unsafe-eval' (what static-site-security originally said)
  firstDraftEverywhere: variant('draft', `/*\n  Content-Security-Policy: ${SKILL_CSP}\n`),
  workerWithoutUnsafeEval: variant('noeval', PROD.replace("default-src 'none'; script-src 'self' 'unsafe-eval'", "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'")),
};
const b = await browser(); const R = {};
for (const [name, headersFile] of Object.entries(variants)) {
  const srv = await serve({ root: '.', headersFile, mounts: { '/vendor/opencv-4.13.0/opencv.js': opencvPath() } });
  const page = await b.newPage();
  const res = await page.goto(srv.url + '/');
  await page.waitForFunction(() => window.finished, null, { timeout: 30000 });
  const events = await page.evaluate(() => window.events);
  const end = events.find(e => ['cv-ready', 'cv-error', 'timeout', 'worker-error'].includes(e.type));
  R[name] = { end: end.type, version: end.version, message: end.message?.slice(0, 120), pageEval: events.find(e => e.type.startsWith('page-eval'))?.type,
    pageCsp: res.headers()['content-security-policy']?.slice(0, 40) };
  await page.close(); await srv.close();
}
console.log(JSON.stringify(R, null, 1));
check(R.production.end === 'cv-ready' && R.production.version === '4.13.0', 'production _headers: opencv.js 4.13.0 reaches cv-ready in the worker');
check(R.production.pageEval === 'page-eval-blocked', 'production _headers: the PAGE still blocks eval/new Function (strict page CSP)');
check(R.firstDraftEverywhere.end === 'cv-error' && /unsafe-eval/.test(R.firstDraftEverywhere.message), "first draft (only 'wasm-unsafe-eval'): cv-error — opencv.js needs 'unsafe-eval' (embind new Function)");
check(R.workerWithoutUnsafeEval.end === 'cv-error', "worker CSP without 'unsafe-eval' fails the same way");
check(/default-src 'none'; script-src 'self' 'unsafe-eval'\n/.test(PROD), "worker CSP is minimal: default-src 'none' (no connect-src data: needed — the single-file wasm is decoded in memory)");
fs.rmSync(tmp, { recursive: true }); await b.close(); done();

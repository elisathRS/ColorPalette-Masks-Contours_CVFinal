// Runs check-deploy.mjs against a local simulation of the Netlify site (same _headers, real opencv.js).
import { execFile } from 'node:child_process'; import { promisify } from 'node:util'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { serve, check, done, opencvPath } from '../../../_verify/lib.mjs';
const pub = fs.mkdtempSync(path.join(os.tmpdir(), 'public-'));
fs.writeFileSync(path.join(pub, 'index.html'), '<!doctype html><title>x</title>');
fs.writeFileSync(path.join(pub, 'cv.worker.js'), 'importScripts("/vendor/opencv-4.13.0/opencv.js");');
const cvFile = opencvPath(); const bytes = fs.statSync(cvFile).size;
const srv = await serve({ root: pub, headersFile: '../01-headers-file-checked/_headers', mounts: { '/vendor/opencv-4.13.0/opencv.js': cvFile } });
// async exec: the simulated server lives in THIS process, so a sync exec would deadlock it
const run = promisify(execFile);
let out = '', code = 0;
try { out = (await run(process.execPath, ['check-deploy.mjs', srv.url], { env: { ...process.env, OPENCV_BYTES: String(bytes) } })).stdout; }
catch (e) { out = e.stdout; code = e.code; }
console.log(out.trim());
check(code === 0 && /DEPLOY OK/.test(out), 'check-deploy.mjs passes against the simulated site');
// And it catches a broken deploy: serve without _headers
const bad = await serve({ root: pub, mounts: { '/vendor/opencv-4.13.0/opencv.js': cvFile } });
let badOut = ''; try { badOut = (await run(process.execPath, ['check-deploy.mjs', bad.url])).stdout; } catch (e) { badOut = e.stdout; }
console.log(badOut.split('\n').filter(l => l.startsWith('FAIL')).join('\n'));
check((badOut.match(/^FAIL/gm) || []).length >= 4, 'a deploy without _headers is caught (missing CSP, nosniff, caching)');
await srv.close(); await bad.close(); fs.rmSync(pub, { recursive: true }); done();

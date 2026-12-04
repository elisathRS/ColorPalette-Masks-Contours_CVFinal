import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { serve, browser, check, done } from '../../../_verify/lib.mjs';
import { tinyWasmBytes } from './tiny-wasm.mjs';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wasm-mime-'));
const good = path.join(dir, 'add.wasm'); fs.writeFileSync(good, tinyWasmBytes());
const broken = path.join(dir, 'broken.wasm'); fs.writeFileSync(broken, new Uint8Array([0, 0x61, 0x73, 0x6d, 1, 0, 0, 0, 0x01, 0xff]));
const srv = await serve({ root: '.', mounts: { '/good.wasm': good, '/wrong.wasm': good, '/broken.wasm': broken },
  types: { '/wrong.wasm': 'application/octet-stream' } });           // same bytes, wrong Content-Type
const b = await browser(); const page = await b.newPage();
const warnings = []; page.on('console', m => m.type() === 'warning' && warnings.push(m.text()));
await page.goto(srv.url + '/index.html'); await page.waitForFunction(() => window.results);
const r = await page.evaluate(() => window.results); console.log(JSON.stringify(r, null, 1));
check(r.streamingGoodMime.type === 'application/wasm' && r.streamingGoodMime.sum === 5, 'instantiateStreaming works with application/wasm');
check(r.streamingWrongMime.error === 'TypeError', 'instantiateStreaming rejects with TypeError for application/octet-stream');
check(r.compileStreamingWrongMime.error === 'TypeError', 'compileStreaming rejects with TypeError for the wrong MIME too');
check(r.fallbackWrongMime.path === 'arraybuffer-fallback' && r.fallbackWrongMime.sum === 42, 'loader falls back to arrayBuffer() + instantiate()');
check(r.fallbackGoodMime.path === 'streaming', 'loader streams when the MIME type is right');
check(r.compileErrorNotHidden.error === 'CompileError', 'a corrupt module surfaces as CompileError (not swallowed by the fallback)');
check(warnings.some(w => w.includes('falling back')), 'fallback is visible as a console warning');
await b.close(); await srv.close(); fs.rmSync(dir, { recursive: true }); done();

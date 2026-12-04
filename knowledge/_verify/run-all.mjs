// Runs every knowledge/<agent>/examples/<example>/verify.mjs and writes RESULTS.md
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { REPO } from './lib.mjs';
const K = path.join(REPO, 'knowledge');
const rows = []; let failed = 0;
for (const agent of fs.readdirSync(K).filter(d => !d.startsWith('_') && fs.statSync(path.join(K, d)).isDirectory()).sort()) {
  const ex = path.join(K, agent, 'examples'); if (!fs.existsSync(ex)) continue;
  for (const e of fs.readdirSync(ex).filter(d => !d.startsWith('_') && fs.statSync(path.join(ex, d)).isDirectory()).sort()) {
    const v = path.join(ex, e, 'verify.mjs');
    if (!fs.existsSync(v)) { rows.push([agent, e, 'not executable (design/spec example)', '–']); continue; }
    let out = '', status;
    try { out = execFileSync(process.execPath, [v], { cwd: path.dirname(v), encoding: 'utf8', timeout: 180000, stdio: ['ignore', 'pipe', 'pipe'] }); status = /^SKIP/m.test(out) ? 'SKIPPED' : 'PASSED'; }
    catch (err) { out = (err.stdout || '') + (err.stderr || ''); status = 'FAILED'; failed++; }
    const n = (out.match(/^PASS /gm) || []).length;
    rows.push([agent, e, status, String(n)]);
    console.log(`\n=== ${agent}/${e}: ${status}\n${out.trim()}`);
  }
}
const md = ['# Example verification results', '', `Run: \`node knowledge/_verify/run-all.mjs\` · ${new Date().toISOString().slice(0, 10)} · Node ${process.version} · Playwright Chromium 1.63.0`, '',
  '| Agent | Example | Result | Checks passed |', '|---|---|---|---|', ...rows.map(r => `| ${r.join(' | ')} |`), ''].join('\n');
fs.writeFileSync(path.join(K, '_verify', 'RESULTS.md'), md);
console.log(`\n${failed ? failed + ' example(s) FAILED' : 'All runnable examples passed'}`);
process.exitCode = failed ? 1 : 0;

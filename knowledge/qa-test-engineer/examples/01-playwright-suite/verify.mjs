// Runs the suite with the real Playwright Test runner: npx playwright test --trace off
import { spawnSync } from 'node:child_process'; import path from 'node:path';
import { REPO, check, done } from '../../../_verify/lib.mjs';
const nm = path.join(REPO, 'knowledge/_verify/node_modules');
const cli = path.join(nm, '@playwright/test/cli.js');
const r = spawnSync(process.execPath, [cli, 'test', '--config', 'playwright.config.cjs', '--trace', 'off'],
  { encoding: 'utf8', env: { ...process.env, NODE_PATH: nm, CI: '' } });
const out = r.stdout + r.stderr; console.log(out.trim());
check(r.status === 0, 'npx playwright test exits 0');
check(/4 passed/.test(out), 'all 4 tests passed');
done();

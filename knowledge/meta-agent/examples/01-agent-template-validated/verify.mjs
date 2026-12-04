// Validates the template (and the real team) with the actual Claude Code CLI, plus our own conventions.
import { execFile } from 'node:child_process'; import { promisify } from 'node:util';
import fs from 'node:fs'; import path from 'node:path';
import { REPO, check, done } from '../../../_verify/lib.mjs';
const run = promisify(execFile);
let cli = true; try { await run('claude', ['--version']); } catch { cli = false; }
if (!cli) { console.log('SKIP: claude CLI not installed'); process.exit(0); }
const v1 = await run('claude', ['plugin', 'validate', 'agents'], { timeout: 60000 }).then(r => r.stdout + r.stderr, e => (e.stdout || '') + (e.stderr || ''));
console.log(v1.trim()); check(/Validation passed/.test(v1), '`claude plugin validate` accepts the agent template');
const v2 = await run('claude', ['plugin', 'validate', path.join(REPO, '.claude/agents')], { timeout: 60000 }).then(r => r.stdout + r.stderr, e => (e.stdout || '') + (e.stderr || ''));
check(/Validation passed/.test(v2), '`claude plugin validate` accepts all 11 team agents');
// Our conventions, checked on every team agent
const dir = path.join(REPO, '.claude/agents');
const files = fs.readdirSync(dir).filter(f => f.endsWith('.md'));
const fm = (t) => Object.fromEntries((t.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? '').split('\n').filter(l => /^\w[\w-]*:/.test(l)).map(l => [l.slice(0, l.indexOf(':')), l.slice(l.indexOf(':') + 1).trim()]));
const bad = [];
const brains = fs.readFileSync(path.join(REPO, 'docs/agent-brains.md'), 'utf8');
for (const f of files) {
  const t = fs.readFileSync(path.join(dir, f), 'utf8'), m = fm(t), id = f.replace(/\.md$/, '');
  if (m.name !== id) bad.push(`${f}: name ≠ filename`);
  if (!m.description) bad.push(`${f}: no description`);
  if (id !== 'orchestrator' && /\bAgent\b|SendMessage/.test(m.tools ?? '')) bad.push(`${f}: expert can spawn/message agents`);
  if (!['opus', 'sonnet', 'haiku'].includes(m.model)) bad.push(`${f}: model must be opus, sonnet or haiku (got ${m.model})`);
  if (!/^## Personality\n\S/m.test(t)) bad.push(`${f}: no "## Personality" section`);
  const row = brains.split('\n').find(l => l.startsWith(`| \`${id}\` |`));
  if (!row || row.split('|')[3].trim() !== m.model) bad.push(`${f}: docs/agent-brains.md row missing or model differs`);
  if (!/## Before you answer[\s\S]*knowledge\//.test(t)) bad.push(`${f}: no "Before you answer" section pointing at knowledge/`);
  if (!fs.existsSync(path.join(REPO, 'knowledge', id, 'docs')) || !fs.existsSync(path.join(REPO, 'knowledge', id, 'examples'))) bad.push(`${id}: knowledge folder incomplete`);
}
console.log(bad.join('\n') || 'conventions OK');
check(files.length === 11 && bad.length === 0, 'all 11 agents: name = filename, description, model + Personality matching docs/agent-brains.md, no Agent/SendMessage for experts, "Before you answer", knowledge/<id>/{docs,examples}');
check(/Agent\(/.test(fm(fs.readFileSync(path.join(dir, 'orchestrator.md'), 'utf8')).tools), 'orchestrator alone has an Agent(...) allowlist');
done();

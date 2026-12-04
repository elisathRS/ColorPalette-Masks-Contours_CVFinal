// Checks the agent ⇄ skill wiring: every preloaded skill exists, ≤ 32 per agent, no orphan skills, descriptions within limits.
import fs from 'node:fs'; import path from 'node:path';
import { execFile } from 'node:child_process'; import { promisify } from 'node:util';
import { REPO, check, done } from '../../../_verify/lib.mjs';
const A = path.join(REPO, '.claude/agents'), S = path.join(REPO, '.claude/skills');
const skills = fs.readdirSync(S).filter(d => fs.existsSync(path.join(S, d, 'SKILL.md')));
const used = new Map(); const problems = [];
for (const f of fs.readdirSync(A).filter(f => f.endsWith('.md'))) {
  const front = fs.readFileSync(path.join(A, f), 'utf8').match(/^---\n([\s\S]*?)\n---/)[1];
  const list = (front.match(/^skills:\n((?:\s+-\s+.*\n?)+)/m)?.[1] ?? '').split('\n').map(l => l.replace(/^\s+-\s+/, '').trim()).filter(Boolean);
  if (list.length > 32) problems.push(`${f}: ${list.length} skills (> 32 are not preloaded)`);
  for (const s of list) { if (!skills.includes(s)) problems.push(`${f}: skill "${s}" has no .claude/skills/${s}/SKILL.md`); used.set(s, [...(used.get(s) ?? []), f.replace('.md', '')]); }
}
for (const s of skills) {
  const t = fs.readFileSync(path.join(S, s, 'SKILL.md'), 'utf8'); const front = t.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? '';
  const desc = front.match(/^description:\s*(.*)$/m)?.[1] ?? '';
  if (!desc) problems.push(`${s}: no description`);
  if (desc.length > 1536) problems.push(`${s}: description ${desc.length} chars (> 1,536 is truncated)`);
  if (/disable-model-invocation:\s*true/.test(front)) problems.push(`${s}: disable-model-invocation blocks preloading`);
  if (!used.has(s)) problems.push(`${s}: not used by any agent`);
}
console.log(problems.join('\n') || `${skills.length} skills, all wired`);
console.log([...used].map(([s, a]) => `${s}: ${a.join(', ')}`).join('\n'));
check(skills.length === 22, '22 skills exist as .claude/skills/<name>/SKILL.md');
check(problems.length === 0, 'every skills: entry resolves, ≤ 32 per agent, descriptions present and < 1,536 chars, none orphaned or un-preloadable');
const run = promisify(execFile);
const v = await run('claude', ['plugin', 'validate', S], { timeout: 60000 }).then(r => r.stdout + r.stderr, e => (e.stdout || '') + (e.stderr || '') || 'no-cli');
if (v === 'no-cli') console.log('SKIP CLI check: claude not installed'); else check(/Validation passed/.test(v), '`claude plugin validate .claude/skills` passes');
done();

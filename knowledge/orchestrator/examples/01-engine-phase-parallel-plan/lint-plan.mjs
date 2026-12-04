// Lints an orchestrator plan: complete task cards, no shared file ownership between parallel tasks, valid agents and dependencies.
import fs from 'node:fs'; import path from 'node:path';
export function lintPlan(plan, agentsDir) {
  const known = new Set(fs.readdirSync(agentsDir).filter(f => f.endsWith('.md')).map(f => f.replace(/\.md$/, '')));
  const problems = [];
  const FIELDS = ['goal', 'context', 'owns', 'frozen', 'acceptance', 'tests'];          // CLAUDE.md task card
  const seen = new Map();
  for (const t of plan.parallel) {
    if (!known.has(t.agent)) problems.push(`unknown agent ${t.agent}`);
    if (t.agent === 'orchestrator') problems.push('orchestrator cannot assign work to itself');
    for (const f of FIELDS) if (!t[f] || (Array.isArray(t[f]) && !t[f].length)) problems.push(`${t.agent}: task card missing "${f}"`);
    for (const file of t.owns ?? []) {
      if (seen.has(file)) problems.push(`${file} owned by both ${seen.get(file)} and ${t.agent} (can't run in parallel)`);
      seen.set(file, t.agent);
    }
  }
  const parallelAgents = new Set(plan.parallel.map(t => t.agent));
  for (const s of plan.then ?? []) for (const dep of s.after) if (!parallelAgents.has(dep)) problems.push(`${s.agent} waits on ${dep}, which is not in this phase`);
  return problems;
}

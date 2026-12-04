// Parses expert handoffs (CLAUDE.md format) and decides what Atlas does next.
const KEYS = ['Summary', 'Files', 'Tests', 'Interfaces', 'Risks', 'Next'];
export function parseHandoffs(text) {
  return text.replace(/<!--[\s\S]*?-->/g, '').trim().split(/\n\s*\n/).map(block => {
    const h = {};
    for (const line of block.split('\n')) { const m = /^(\w+):\s*(.*)$/.exec(line); if (m && KEYS.includes(m[1])) h[m[1].toLowerCase()] = m[2].trim(); }
    return h;
  });
}
export function route(h, knownAgents) {
  const actions = [];
  const missing = KEYS.filter(k => !(k.toLowerCase() in h));
  if (missing.length) return [{ kind: 'reject', reason: `handoff missing ${missing.join(', ')}` }];
  if (/failed|not run/i.test(h.tests) || !/passed/i.test(h.tests)) actions.push({ kind: 'not-done', reason: `tests: ${h.tests}` });
  if (!/^none$/i.test(h.interfaces)) actions.push({ kind: 'interface-review', reason: `frozen interface touched: ${h.interfaces}`, with: 'owner + orchestrator' });
  const next = /^([a-z-]+)\s+needs\s+(.*)$/i.exec(h.next);
  if (next) actions.push(knownAgents.includes(next[1]) ? { kind: 'spawn', agent: next[1], task: next[2] } : { kind: 'reject', reason: `unknown agent ${next[1]}` });
  if (!actions.length) actions.push({ kind: 'merge' });
  return actions;
}

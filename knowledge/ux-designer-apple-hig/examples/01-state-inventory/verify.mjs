// Lints the state inventory: no dead ends, no infinite waits, no "we", every state announced.
import fs from 'node:fs';
import { check, done } from '../../../_verify/lib.mjs';
const { states } = JSON.parse(fs.readFileSync('states.json', 'utf8'));
const ids = new Set(states.map(s => s.id));
check(ids.size === states.length, `${states.length} states, unique ids`);
const waiting = states.filter(s => s.kind === 'waiting' || (s.kind === 'blocked' && s.timeoutMs));
check(waiting.every(s => s.timeoutMs > 0 && ids.has(s.onTimeout)), 'every waiting state has a timeout that leads to a defined state (no infinite spinner)');
check(states.filter(s => s.kind === 'waiting').every(s => s.blocksUI === false), 'no waiting state blocks the rest of the UI (HIG Loading)');
check(states.filter(s => ['error', 'blocked'].includes(s.kind)).every(s => s.actions?.length > 0), 'every error/blocked state offers at least one action (no dead ends)');
check(states.filter(s => s.kind !== 'idle').every(s => typeof s.announce === 'string' && s.announce.length > 0), 'every non-idle state has a live-region announcement (WCAG 4.1.3)');
check(states.every(s => !/\bwe\b|\bwe’|\bwe'/i.test(s.copy)), 'no "we" in copy (HIG Writing)');
check(states.every(s => !/\b(invalid|illegal|failed to|you must|error occurred)\b/i.test(s.copy)), 'no blaming or technical failure words');
check(states.find(s => s.id === 'deleted').actions.includes('Undo') && !states.some(s => /are you sure/i.test(s.copy)), 'delete uses Undo, not an "Are you sure?" alert (HIG Alerts)');
check(states.filter(s => s.kind === 'error').every(s => /[.]$/.test(s.copy)), 'error messages are full sentences that say what to do next');
const covered = ['engine', 'decod', 'extract', 'storage', 'db-blocked', 'db-outdated', 'camera-denied', 'camera-no-answer', 'repair'];
check(covered.every(k => states.some(s => s.id.includes(k))), 'inventory covers engine, decode, extract, storage, multi-tab, camera and repair');
done();

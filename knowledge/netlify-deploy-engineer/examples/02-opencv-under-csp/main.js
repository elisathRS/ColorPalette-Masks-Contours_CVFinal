// External script (no inline JS: the page CSP forbids it). Collects what the worker reports.
window.events = [];
document.addEventListener('securitypolicyviolation', (e) => events.push({ type: 'csp-violation(page)', directive: e.violatedDirective }));
try { new Function('return 1')(); events.push({ type: 'page-eval-allowed' }); } catch (e) { events.push({ type: 'page-eval-blocked' }); }
const w = new Worker('/cv.worker.js');
const t = setTimeout(() => { events.push({ type: 'timeout' }); window.finished = true; }, 20000);
w.onmessage = ({ data }) => { events.push(data); if (data.type === 'cv-ready' || data.type === 'cv-error') { clearTimeout(t); window.finished = true; document.getElementById('status').textContent = data.type; } };
w.onerror = (e) => { events.push({ type: 'worker-error', message: e.message }); clearTimeout(t); window.finished = true; };

// Main-thread client for the engine worker (protocol v1, docs/00-architecture.md §5).
// Every wait has a timeout; a stuck worker is terminated and respawned; nothing can spin forever.
export const V = 1;

export class CvClient {
  constructor(url, { readyMs = 30000, jobMs = 20000, pingMs = 2000 } = {}) {
    Object.assign(this, { url, readyMs, jobMs, pingMs });
    this.pending = new Map(); this.restarts = 0; this.spawn();
  }
  spawn() {
    const w = new Worker(this.url);                                   // classic worker (opencv.js uses importScripts)
    this.w = w;
    this.ready = new Promise((resolve, reject) => {
      const t = setTimeout(() => { reject(new Error('Engine did not start in time')); this.kill('ready-timeout'); }, this.readyMs);
      w.onmessage = ({ data }) => {
        if (data?.v !== V) return;
        if (data.type === 'cv-ready') { clearTimeout(t); resolve(); return; }     // resolve with NO value (never with cv)
        if (data.type === 'cv-error') { clearTimeout(t); reject(new Error(data.message)); return; }
        const p = this.pending.get(data.id); if (!p) return;                        // stale reply → drop
        this.pending.delete(data.id); clearTimeout(p.timer);
        data.type === 'error' ? p.reject(Object.assign(new Error(data.message), { code: data.code })) : p.resolve(data);
      };
      w.onerror = (e) => { e.preventDefault(); clearTimeout(t); reject(new Error('Engine crashed: ' + e.message)); this.failAll('CRASHED'); };
    });
    this.ready.catch(() => {});                                       // callers observe it; avoid unhandled-rejection noise
  }
  kill(reason) { this.w.terminate(); this.failAll(reason); }
  restart(reason) { this.kill(reason); this.restarts++; this.spawn(); }
  failAll(code) {
    for (const p of this.pending.values()) { clearTimeout(p.timer); p.reject(Object.assign(new Error('Engine restarted'), { code })); }
    this.pending.clear();
  }
  request(msg, transfer = [], timeoutMs = this.jobMs) {
    return this.ready.then(() => new Promise((resolve, reject) => {
      const id = crypto.randomUUID();
      const timer = setTimeout(() => {                                // watchdog: cv.kmeans can't be interrupted, so kill the thread
        this.pending.delete(id); reject(Object.assign(new Error('Timed out'), { code: 'TIMEOUT' })); this.restart('TIMEOUT');
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      this.w.postMessage({ v: V, id, ...msg }, transfer);
    }));
  }
  extract(imageData, params) {
    const { width, height, data } = imageData;
    return this.request({ type: 'extract', width, height, buffer: data.buffer, params }, [data.buffer]);   // zero-copy transfer
  }
  ping() { return this.request({ type: 'ping' }, [], this.pingMs); }
}

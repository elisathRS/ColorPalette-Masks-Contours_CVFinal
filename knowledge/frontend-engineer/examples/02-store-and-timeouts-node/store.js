// js/app/store.js + controller helpers: one writer (the controller), many readers (views).
export function createStore(initial) {
  let state = Object.freeze({ ...initial }); const subs = new Set();
  return {
    get: () => state,
    set(patch) { state = Object.freeze({ ...state, ...patch }); for (const fn of subs) fn(state); },
    subscribe(fn) { subs.add(fn); fn(state); return () => subs.delete(fn); },
  };
}

export class TimeoutError extends Error { constructor(code, ms) { super(`${code} after ${ms} ms`); this.code = code; } }

/** Every wait gets a deadline. Rejects with TimeoutError(code) and clears its timer either way. */
export function withTimeout(promise, ms, code = 'TIMEOUT') {
  let t;
  const timeout = new Promise((_, reject) => { t = setTimeout(() => reject(new TimeoutError(code, ms)), ms); });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(t));
}

/** Controller for one extraction: phases with deadlines, stale results ignored. */
export function createController(store, { decode, engine, save }, limits = { decodeMs: 10000, extractMs: 20000, saveMs: 5000 }) {
  let current = 0;
  return {
    async extract(file) {
      const job = ++current;
      const live = () => job === current;                       // a newer photo supersedes this job
      try {
        store.set({ phase: 'decoding', error: null });
        const img = await withTimeout(decode(file), limits.decodeMs, 'DECODE_TIMEOUT');
        if (!live()) return 'stale';
        store.set({ phase: 'extracting' });
        const result = await withTimeout(engine(img), limits.extractMs, 'EXTRACT_TIMEOUT');
        if (!live()) return 'stale';
        store.set({ phase: 'saving', colors: result.colors });
        await withTimeout(save(result), limits.saveMs, 'SAVE_TIMEOUT');
        if (!live()) return 'stale';
        store.set({ phase: 'result' });
        return 'ok';
      } catch (e) {
        if (!live()) return 'stale';
        store.set({ phase: 'error', error: e.code ?? 'UNKNOWN' });
        return 'error';
      }
    },
  };
}

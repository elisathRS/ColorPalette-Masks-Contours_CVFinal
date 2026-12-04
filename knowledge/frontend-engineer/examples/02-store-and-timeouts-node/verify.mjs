import { check, done } from '../../../_verify/lib.mjs';
import { createStore, withTimeout, createController, TimeoutError } from './store.js';
const sleep = (ms, v) => new Promise(r => setTimeout(() => r(v), ms));
const never = () => new Promise(() => {});

const s = createStore({ phase: 'idle', colors: [], error: null }); const seen = [];
s.subscribe(st => seen.push(st.phase));
let threw = false; try { s.get().phase = 'x'; } catch { threw = true; }
check(threw || s.get().phase === 'idle', 'state is frozen (views cannot mutate it)');

const r1 = await withTimeout(sleep(5, 'ok'), 100); check(r1 === 'ok', 'withTimeout passes through a fast result');
const t0 = Date.now(); let err;
try { await withTimeout(never(), 50, 'ENGINE_READY_TIMEOUT'); } catch (e) { err = e; }
check(err instanceof TimeoutError && err.code === 'ENGINE_READY_TIMEOUT' && Date.now() - t0 < 500, 'a promise that never settles becomes a typed timeout');

const colors = [{ rgb: [231, 111, 81], hex: '#E76F51', share: 1 }];
const fast = { decode: async () => 'img', engine: async () => ({ colors }), save: async () => {} };
const c1 = createController(s, fast, { decodeMs: 100, extractMs: 100, saveMs: 100 });
check(await c1.extract('a.jpg') === 'ok' && s.get().phase === 'result', 'happy path ends in result');
check(seen.join('>') === 'idle>decoding>extracting>saving>result', 'subscribers see every phase in order: ' + seen.join('>'));

const hung = createController(s, { ...fast, engine: never }, { decodeMs: 100, extractMs: 60, saveMs: 100 });
check(await hung.extract('b.jpg') === 'error' && s.get().error === 'EXTRACT_TIMEOUT', 'hung engine → error phase EXTRACT_TIMEOUT (no infinite spinner)');

const hungDb = createController(s, { ...fast, save: never }, { decodeMs: 100, extractMs: 100, saveMs: 40 });
check(await hungDb.extract('c.jpg') === 'error' && s.get().error === 'SAVE_TIMEOUT' && s.get().colors.length === 1,
  'blocked DB → SAVE_TIMEOUT but the extracted colors stay on screen');

const slowFirst = createController(s, { decode: (f) => sleep(f === 'old.jpg' ? 80 : 5, f), engine: async (img) => ({ colors: [{ hex: img }] }), save: async () => {} });
const [a, b] = await Promise.all([slowFirst.extract('old.jpg'), sleep(10).then(() => slowFirst.extract('new.jpg'))]);
check(a === 'stale' && b === 'ok' && s.get().colors[0].hex === 'new.jpg', 'a newer photo wins; the older, slower job is dropped as stale');
done();

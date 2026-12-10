// "Show in photo" (docs/ux-spec.md section 10): one color at a time, the label map and regions live in memory for the current analysis only.
// This module is the only writer of store.locate. The default model builder is synchronous (the data is already here), so "preparing" shows
// only when a builder returns a promise. Every wait is bounded by TIMEOUTS.locateMs.
import { store } from './state.js';
import { TIMEOUTS, LOCATE } from './config.js';
import { withTimeout } from './async.js';
import { summarize, percentWords } from '../image/regions.js';
import { formatHex, formatShare } from '../color/format.js';
import { $, focusEl } from '../ui/dom.js';
import { COPY } from '../ui/copy.js';
import { announce } from '../ui/announce.js';

let analysis = null;        // { colors, width, height, labelMap:Uint8Array, regions } for the photo on screen
let token = 0;              // a newer selection or a clear drops older results
let preparingTimer = 0;

export const getAnalysis = () => analysis;
export function setAnalysis(a) { analysis = a; }
export function dropAnalysis() { analysis = null; clearSelection(); }

const isBusy = () => ['decoding', 'waiting-engine', 'extracting'].includes(store.get().job.phase);
const SHOWING = new Set(['preparing', 'one', 'many', 'many-capped', 'small']);
export const isPressed = (i) => store.get().locate.index === i && SHOWING.has(store.get().locate.state);
const hasSelection = () => store.get().locate.state !== 'idle';

/** The status for one color, from the engine data. Throws when the data is missing or inconsistent (-> locate-error). */
function defaultBuilder(i) {
  const a = analysis, colors = store.get().result?.colors;
  if (!a || !colors || a.colors !== colors) throw new Error('no analysis for these colors');
  if (!(a.labelMap instanceof Uint8Array) || a.labelMap.length !== a.width * a.height || !Array.isArray(a.regions) || !colors[i]) throw new Error('bad analysis');
  return { ...summarize(a.regions[i], colors[i].share, LOCATE), hex: colors[i].hex || formatHex(colors[i].rgb), index: i };
}
let builder = defaultBuilder;
/** Test seam: replace the model builder (return a model, a promise of one, or throw). Call with no argument to restore. */
export function setModelBuilder(fn) { builder = fn || defaultBuilder; }

function announceModel(m) {
  const pct = percentWords(m.covered);
  if (m.state === 'small') return announce(COPY.locateSmallAnnounce(m.hex));
  announce(COPY.locateShowing(m.hex, m.count, pct, m.capped));
}

function show(i, model) {
  store.set({ locate: { index: i, state: model.state, model } });
  announceModel(model);
}
function fail(i, state) {
  store.set({ locate: { index: i, state, model: null } });
  announce(state === 'timeout' ? COPY.locateTimeoutAnnounce : COPY.locateErrorAnnounce);
}

/** Select color i (or switch to it). Ignored while the colors are being found. */
export function select(i) {
  if (isBusy() || store.get().result?.mode !== 'unsaved') return;
  const my = ++token;
  clearTimeout(preparingTimer);
  let out;
  try { out = builder(i); } catch (e) { console.warn('locate failed', e); return fail(i, 'error'); }
  if (!out || typeof out.then !== 'function') return show(i, out);
  store.set({ locate: { index: i, state: 'preparing', model: null } });
  preparingTimer = setTimeout(() => { if (my === token) announce(COPY.locatePreparingAnnounce); }, TIMEOUTS.locatePreparingAnnounceMs);
  withTimeout(out, TIMEOUTS.locateMs, 'LOCATE_TIMEOUT').then(
    (m) => { if (my === token) { clearTimeout(preparingTimer); show(i, m); } },
    (e) => { if (my !== token) return; clearTimeout(preparingTimer); if (e?.code !== 'LOCATE_TIMEOUT') console.warn('locate failed', e); fail(i, e?.code === 'LOCATE_TIMEOUT' ? 'timeout' : 'error'); },
  );
}

/** Press on a color's button: select, or clear when it is already showing. */
export function toggle(i) { if (isPressed(i)) clearSelection({ say: true }); else select(i); }

/** Back to idle. say: announce "Showing the whole photo". focusIndex: move focus to that color's Show button. */
export function clearSelection({ say = false, focusIndex = null } = {}) {
  const had = hasSelection();
  token++; clearTimeout(preparingTimer);
  if (had) store.set({ locate: { index: null, state: 'idle', model: null } });
  if (had && say) announce(COPY.locateCleared);
  if (focusIndex != null) focusEl(locateButton(focusIndex));
}
export const locateButton = (i) => document.querySelector(`#palette-list li.swatch[data-index="${i}"] button[data-role="locate"]`);

function clearButton() { const i = store.get().locate.index; clearSelection({ say: true, focusIndex: i }); }
function retryButton() { const i = store.get().locate.index; if (i == null) return; select(i); focusEl(locateButton(i)); }

// A tap on the photo or on empty page background clears. A drag or scroll that started there does not (movement limit).
const CLICK_SLOP_PX = 8;
const BACKGROUND = ['view', 'view__header', 'btn-row', 'field', 'palette'];
export function initLocate() {
  const view = $('view-result'), stage = $('result-stage');
  let down = null;
  view.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; });
  // a click follows pointerup at once; if none did (a drag that ended elsewhere), forget the stale start point
  view.addEventListener('pointerup', () => setTimeout(() => { down = null; }, 0));
  view.addEventListener('pointercancel', () => { down = null; });
  view.addEventListener('click', (e) => {
    const moved = down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > CLICK_SLOP_PX;
    down = null;
    if (moved || !hasSelection() || e.target.closest('button, a, input, select, textarea, label')) return;
    const t = e.target;
    const onPhoto = stage.contains(t);
    const onBackground = t === view || BACKGROUND.some((c) => t.classList.contains(c)) && !t.closest('li.swatch');
    if (onPhoto || onBackground) clearSelection({ say: true });
  });
  view.addEventListener('click', (e) => {
    if (e.target.closest('#btn-locate-clear')) clearButton();
    else if (e.target.closest('#btn-locate-retry')) retryButton();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || e.defaultPrevented || !hasSelection() || store.get().view !== 'result') return;
    if (document.querySelector('dialog[open]')) return;
    const a = document.activeElement;
    if (a && a !== document.body && !view.contains(a)) return;
    clearSelection({ say: true });
  });
  // The content changed under the selection (new colors, other view, saved palette, no result): clear silently.
  store.watch((s) => s.result?.colors, () => clearSelection());
  store.watch((s) => s.view, (v) => { if (v !== 'result') clearSelection(); });
  store.watch((s) => s.result?.mode, (m) => { if (m !== 'unsaved') clearSelection(); });
}

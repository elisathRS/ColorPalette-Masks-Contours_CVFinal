// "Show in photo" view (docs/ux-spec.md section 10): swatch buttons, dim canvas, outlines, badges and the status line under the photo.
// The <img> is never filtered. All text goes in through textContent. Rendered from state; the overlay is redrawn only when the model changes.
import { $, el, clear } from './dom.js';
import { COPY } from './copy.js';
import { LOCATE } from '../app/config.js';
import { maskPixels, polygonPath, anchorFor, placeBadges, percentWords } from '../image/regions.js';
import { formatShare, describeColor } from '../color/format.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const SHOWING = new Set(['preparing', 'one', 'many', 'many-capped', 'small']);
const memo = { model: undefined, key: '', analysis: undefined };
let scrim = null;      // reusable RGBA buffer

/** One-time setup: the status line reserves its room (no layout jump), the photo uses the same orientation as the analysis decode. */
export function initLocateView() {
  const img = $('result-photo');
  img.style.imageOrientation = 'from-image';          // same rule as createImageBitmap(..., {imageOrientation:'from-image'})
  const setAr = () => { if (img.naturalWidth && img.naturalHeight) $('result-stage').style.setProperty('--ar', String(img.naturalWidth / img.naturalHeight)); };
  img.addEventListener('load', setAr);
  setAr();
}

const prefersMoreContrast = () => typeof matchMedia === 'function' && matchMedia('(prefers-contrast: more)').matches;

/** The dim color: the --region-dim token (55% black, 72% under contrast more), resolved to RGBA by the canvas itself. Falls back to config. */
function dimColor() {
  const fallback = [0, 0, 0, Math.round((prefersMoreContrast() ? LOCATE.scrimAlphaContrast : LOCATE.scrimAlpha) * 255)];
  try {
    const v = getComputedStyle(document.documentElement).getPropertyValue('--region-dim').trim();
    if (!v) return fallback;
    const px = document.createElement('canvas'); px.width = px.height = 1;
    const g = px.getContext('2d', { willReadFrequently: true });
    g.fillStyle = v; g.fillRect(0, 0, 1, 1);
    const d = g.getImageData(0, 0, 1, 1).data;
    return d[3] ? [d[0], d[1], d[2], d[3]] : fallback;   // premultiplied rounding is fine for black; a fully transparent value is a bad token
  } catch { return fallback; }
}

function clearOverlay() {
  const c = $('locate-overlay'), svg = $('locate-outline'), b = $('locate-badges');
  svg.toggleAttribute('hidden', true); b.hidden = true;   // SVGElement has no .hidden property. The canvas stays displayed: data-mask fades it (CSS)
  $('result-stage').dataset.mask = 'off';
  clear(svg); clear(b);
  memo.model = undefined;
}

function drawOverlay(model, a, index) {
  const c = $('locate-overlay'), svg = $('locate-outline'), badges = $('locate-badges');
  // dim: pixels of the color stay transparent (true color), the rest gets a semi-transparent black scrim
  const { data, selected } = maskPixels(a.labelMap, index, dimColor(), scrim);
  scrim = data;
  if (selected > 0) {
    if (c.width !== a.width || c.height !== a.height) { c.width = a.width; c.height = a.height; }
    c.getContext('2d').putImageData(new ImageData(data, a.width, a.height), 0, 0);
  } else c.getContext('2d').clearRect(0, 0, c.width, c.height);   // nothing selected in the map: no dim
  // outlines: all black 4 px casings first, then all white 2 px cores (docs/ui-spec.md 8.3)
  clear(svg); clear(badges);
  svg.setAttribute('viewBox', `0 0 ${a.width} ${a.height}`);
  const paths = model.shown.map((r) => polygonPath(r.points));
  for (const cls of ['region-outline__halo', 'region-outline__line']) {
    paths.forEach((d) => {
      if (!d) return;                                  // no outline for this area (empty points): still counted and badged
      const p = document.createElementNS(SVG_NS, 'path');
      p.setAttribute('class', cls); p.setAttribute('d', d);
      svg.append(p);
    });
  }
  svg.toggleAttribute('hidden', !svg.firstChild);
  const stage = $('result-stage');
  stage.dataset.mask = 'on';                          // Sable: shows the dim (fade), outlines and badges
  if (!svg.firstChild && !model.shown.length) stage.dataset.outlines = 'off'; else delete stage.dataset.outlines;
  const anchors = model.shown.map((r) => anchorFor(r.points || [], r.bbox));
  const spots = placeBadges(anchors, a.width, a.height, stage.clientWidth || a.width, stage.clientHeight || a.height, LOCATE.badgeSizePx * (prefersMoreContrast() ? 28 / 24 : 1));
  model.shown.forEach((r, k) => {
    const b = el('span', { class: 'region-badge', 'data-role': 'locate-badge', 'aria-hidden': 'true', text: String(r.n) });
    b.style.setProperty('--x', spots[k].x.toFixed(2)); b.style.setProperty('--y', spots[k].y.toFixed(2));
    badges.append(b);
  });
  badges.hidden = !badges.firstChild;
}

function buildStatus(box, state, model, colors) {
  clear(box);
  const chip = el('div', { class: 'region-chip' });         // solid card in flow under the photo (Sable); buttons sit beside it
  const text = el('p', { id: 'locate-text', class: 'region-chip__text' });
  chip.append(text); box.append(chip);
  const actions = [];
  if (state === 'idle') { text.textContent = COPY.locateIdle; text.className = 'region-chip__note'; }   // quiet 14 px hint: fits the reserved two lines
  else if (state === 'unavailable') text.textContent = COPY.locateUnavailable;
  else if (state === 'preparing') {
    text.textContent = COPY.locatePreparing; actions.push('clear');
    chip.append(el('div', { class: 'region-chip__note', 'aria-hidden': 'true' }, el('div', { class: 'progress progress--inline progress--indeterminate' }, el('span', { class: 'progress__bar' }))));   // sits in the note line: no height change
  }
  else if (state === 'timeout') { text.textContent = COPY.locateTimeout; actions.push('retry', 'clear'); }
  else if (state === 'error') { text.textContent = COPY.locateError; actions.push('retry', 'clear'); }
  else if (state === 'small') {
    text.textContent = COPY.locateSmall;
    chip.append(el('p', { class: 'region-chip__note', text: COPY.locateSmallNote }));
    actions.push('clear');
  } else {
    // "3 areas · 14% of the photo" (the spoken text comes from #status and #locate-areas)
    text.textContent = `${COPY.locateAreas(model.count)} · ${COPY.locateOfPhoto(formatShare(model.covered))}`;   // one plain text node: reads "3 areas · 14% of the photo"
    if (model.capped) chip.append(el('p', { class: 'region-chip__note', text: COPY.locateCapped(model.capped) }));
    if (model.hasScattered) chip.append(el('p', { class: 'region-chip__note', text: COPY.locateScattered }));
    if (LOCATE.hint && model.scattered >= LOCATE.hintMinScatteredOfColor * (colors[model.index]?.share || 1)) chip.append(el('p', { class: 'region-chip__note', text: COPY.locateHint }));
    actions.push('clear');
    const word = describeColor(colors[model.index].rgb);
    const ol = el('ol', { id: 'locate-areas', class: 'visually-hidden' });
    for (const r of model.shown) ol.append(el('li', { text: COPY.locateAreaName(word.charAt(0).toUpperCase() + word.slice(1), r.n, model.shown.length, percentWords(r.share)) }));
    box.append(ol);
  }
  if (actions.length) {
    const row = el('div', { class: 'btn-row locate-actions' });
    if (actions.includes('retry')) row.append(el('button', { id: 'btn-locate-retry', type: 'button', class: 'btn btn--secondary btn--sm', text: COPY.locateRetry }));
    row.append(el('button', { id: 'btn-locate-clear', type: 'button', class: 'btn btn--plain btn--sm', text: COPY.locateClear, 'aria-describedby': 'locate-text' }));
    box.append(row);
  }
}

/** s = app state, a = analysis ({width,height,labelMap,...}) or null. */
export function renderLocate(s, a) {
  const r = s.result, box = $('locate-status'), view = $('view-result');
  const loc = s.locate;
  const has = !!(r && r.colors);
  const unavailable = has && r.mode === 'saved';          // an unsaved result without a label map shows nothing (no "aren't saved" note)
  const state = !has || (!unavailable && !r.locatable) ? null : unavailable ? 'unavailable' : loc.state;
  const showing = !unavailable && SHOWING.has(loc.state) && loc.index != null;
  const busy = ['decoding', 'waiting-engine', 'extracting'].includes(s.job.phase);

  if (a) $('result-stage').style.setProperty('--ar', String(a.width / a.height));   // the label map has the photo's (oriented) aspect

  // swatch buttons and selected look
  for (const li of document.querySelectorAll('#palette-list li.swatch')) {
    const i = Number(li.dataset.index), on = showing && loc.index === i;
    const btn = li.querySelector('button[data-role="locate"]');
    if (on) li.dataset.selected = 'true'; else delete li.dataset.selected;
    if (!btn) continue;
    btn.setAttribute('aria-pressed', String(on));
    btn.setAttribute('aria-disabled', String(busy));
    if (on) btn.setAttribute('aria-describedby', 'locate-text'); else btn.removeAttribute('aria-describedby');
  }
  if (showing) view.dataset.locating = String(loc.index); else delete view.dataset.locating;

  // status line
  box.hidden = !state;
  if (state) {
    const key = `${state}|${loc.index}|${r.colors.length}`;
    if (key !== memo.key || loc.model !== memo.statusModel) { memo.key = key; memo.statusModel = loc.model; buildStatus(box, state, loc.model, r.colors); }
    box.dataset.state = state;
    const m = loc.model;
    if (!unavailable && m && m.state !== 'small') {
      box.dataset.regions = String(m.count); box.dataset.covered = String(Math.round(m.covered * 100));
      if (m.hasScattered) box.dataset.scattered = 'true'; else delete box.dataset.scattered;
    } else if (!unavailable && m) { box.dataset.regions = '0'; box.dataset.covered = '0'; delete box.dataset.scattered; }
    else { delete box.dataset.regions; delete box.dataset.covered; delete box.dataset.scattered; }
  } else { memo.key = ''; memo.statusModel = undefined; }

  // overlay: only for a ready model (never dim before there is something to show)
  const ready = showing && loc.model && a && loc.state !== 'preparing';
  if (!ready) { if (memo.model !== undefined) clearOverlay(); return; }
  if (memo.model !== loc.model || memo.analysis !== a) { memo.analysis = a; drawOverlay(loc.model, a, loc.index); memo.model = loc.model; }
}

// Helpers for the "Show in photo" specs (docs/ux-spec.md section 10). Fixtures: tests/fixtures/make-locate-fixtures.mjs (flat colors, exact shares).
const path = require('node:path');
const { expect } = require('@playwright/test');
const A = require('./app.cjs');

const fixture = (name) => path.join(A.ROOT, 'tests/fixtures', `locate-${name}.png`);
const ORANGE = [242, 140, 40];

/** Open the app, choose a fixture, set k=3 (the fixtures have 3 flat colors) and wait for the new palette. */
async function openFixture(page, name) {
  const logs = await A.openApp(page);
  await A.choose(page, fixture(name));
  await A.waitPalette(page);
  await setThreeColors(page);
  return logs;
}
async function setThreeColors(page) {
  const n = await page.locator('#palette-list li.swatch').count();
  if (n === 3) return;
  for (let i = 0; i < n - 3; i++) await page.locator('#stepper-k-minus').click();
  await page.locator('#btn-update').click();
  await expect(page.locator('#palette-list li.swatch')).toHaveCount(3);
  await A.waitPalette(page);
}
/** Index of the swatch closest to an RGB color (k-means order is random). */
async function swatchIndex(page, rgb = ORANGE) {
  const hexes = await page.locator('#palette-list li.swatch').evaluateAll((l) => l.map((x) => x.dataset.hex));
  const d = hexes.map((h) => [1, 3, 5].reduce((s, o, c) => s + (parseInt(h.slice(o, o + 2), 16) - rgb[c]) ** 2, 0));
  return d.indexOf(Math.min(...d));
}
const locateBtn = (page, i) => page.locator(`#palette-list li.swatch[data-index="${i}"] button[data-role="locate"]`);
async function select(page, rgb = ORANGE) { const i = await swatchIndex(page, rgb); await locateBtn(page, i).click(); return i; }
const status = (page) => page.locator('#locate-status');
async function waitState(page, state) { await expect(status(page)).toHaveAttribute('data-state', state); }

/** Record every non-empty text that #status takes, in order (window.__said). Call before the action. */
async function recordStatus(page) {
  await page.evaluate(() => {
    window.__said = [];
    const n = document.getElementById('status');
    new MutationObserver(() => { if (n.textContent) window.__said.push(n.textContent); }).observe(n, { childList: true, characterData: true, subtree: true });
  });
}
const said = (page) => page.evaluate(() => window.__said.slice());

/** Let the 150 ms dim fade and any sheet animation finish. */
// Infinite animations (the indeterminate indicator in `preparing`) are skipped: awaiting them would run out the 10 s timeout.
const settle = (page) => page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect.getComputedTiming().endTime !== Infinity).map((a) => a.finished.catch(() => {}))));

/** Screenshot of the photo stage as RGBA rows: { w, h, data } (device scale factor 1 is configured, so 1 px = 1 css px). */
async function stagePixels(page) {
  await settle(page);
  const png = await page.locator('#result-stage').screenshot({ animations: 'disabled' });
  return page.evaluate(async (b64) => {
    const bin = atob(b64), u = new Uint8Array(bin.length); for (let k = 0; k < bin.length; k++) u[k] = bin.charCodeAt(k);
    const bmp = await createImageBitmap(new Blob([u], { type: 'image/png' }));   // no fetch(): the page CSP has no data: in connect-src
    const c = new OffscreenCanvas(bmp.width, bmp.height), g = c.getContext('2d'); g.drawImage(bmp, 0, 0);
    return { w: bmp.width, h: bmp.height, data: Array.from(g.getImageData(0, 0, bmp.width, bmp.height).data) };
  }, png.toString('base64'));
}
const lum = (r, g, b) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
const ratio = (a, b) => { const [hi, lo] = a > b ? [a, b] : [b, a]; return (hi + 0.05) / (lo + 0.05); };

module.exports = { fixture, ORANGE, openFixture, setThreeColors, swatchIndex, locateBtn, select, status, waitState, recordStatus, said, settle, stagePixels, lum, ratio };

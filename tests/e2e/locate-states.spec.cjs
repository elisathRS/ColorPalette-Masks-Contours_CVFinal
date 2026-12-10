// "Show in photo": result states and copy (docs/ux-spec.md 10.10 L3, L6-L8c, L19, L24). Owner: Vera.
// Real app, real engine, generated flat-color fixtures (tests/fixtures/make-locate-fixtures.mjs): the expected numbers are exact, not guessed.
const fs = require('node:fs');
const { test, expect } = require('@playwright/test');
const A = require('./helpers/app.cjs');
const L = require('./helpers/locate.cjs');

const truth = (n) => JSON.parse(fs.readFileSync(L.fixture(n).replace(/\.png$/, '.json'), 'utf8'));
const idx = (page) => L.swatchIndex(page);
const shareOf = async (page, i) => (await A.readSwatches(page))[i].share;

test('L3 + L8a: F1 three blocks: "3 areas · 19% of the photo", names, no scattered line', async ({ page }) => {
  const t = truth('f1-three-blocks');
  const logs = await L.openFixture(page, 'f1-three-blocks');
  const i = await L.select(page);
  await L.waitState(page, 'many');
  const st = L.status(page);
  await expect(st).toHaveAttribute('data-regions', String(t.counted));
  await expect(st).toHaveAttribute('data-covered', String(t.coveredPercent));
  await expect(page.locator('#locate-text')).toHaveText('3 areas · 19% of the photo');
  await expect(page.locator('[data-role="locate-badge"]')).toHaveText(['1', '2', '3']);
  await expect(page.locator('#locate-areas li')).toHaveText([/area 1 of 3, 12 percent of the photo$/, /area 2 of 3, 5 percent of the photo$/, /area 3 of 3, 2 percent of the photo$/]);
  // C1: covered is never larger than the swatch share (+1 point); nothing scattered, so no second line
  expect(Math.abs((await shareOf(page, i)) - 0.19)).toBeLessThan(0.011);
  await expect(st).not.toHaveAttribute('data-scattered', /.*/);
  await expect(st.getByText('Plus small scattered spots')).toHaveCount(0);
  expect(logs).toEqual([]);
});

test('L8a: F1 + 3% scattered pixels: the quiet line shows, has no digits, and covered + scattered stays within the swatch share', async ({ page }) => {
  await L.openFixture(page, 'f1-scattered');
  const i = await L.select(page);
  await L.waitState(page, 'many');
  const st = L.status(page);
  await expect(st).toHaveAttribute('data-scattered', 'true');
  await expect(st).toHaveAttribute('data-covered', '19');
  const line = st.getByText('Plus small scattered spots');
  await expect(line).toHaveCount(1);
  expect(await line.textContent()).not.toMatch(/\d/);
  const share = await shareOf(page, i);
  expect(share).toBeGreaterThan(0.2);                                   // 22% swatch share
  expect(0.19).toBeLessThanOrEqual(share + 0.011);
});

test('L6 + L19: F2 one block: "1 area · 20% of the photo", one badge, no scattered line, announcement', async ({ page }) => {
  await L.openFixture(page, 'f2-one-block');
  await L.recordStatus(page);
  const i = await L.select(page);
  await L.waitState(page, 'one');
  const hex = await page.locator(`#palette-list li.swatch[data-index="${i}"]`).getAttribute('data-hex');
  await expect(page.locator('#locate-text')).toHaveText('1 area · 20% of the photo');
  await expect(page.locator('[data-role="locate-badge"]')).toHaveText(['1']);
  await expect(page.locator('#locate-areas li')).toHaveCount(1);
  await expect(L.status(page)).not.toHaveAttribute('data-scattered', /.*/);
  await expect(page.locator('#status')).toHaveText(`Showing ${hex}: 1 area, 20 percent of the photo`);
});

test('L7 + L19: F3 isolated pixels: "Spread in small spots", dimmed photo, no badges, Clear, announcement', async ({ page }) => {
  await L.openFixture(page, 'f3-scattered');
  await L.recordStatus(page);
  const i = await L.select(page);
  await L.waitState(page, 'small');
  const hex = await page.locator(`#palette-list li.swatch[data-index="${i}"]`).getAttribute('data-hex');
  await expect(page.locator('#locate-text')).toHaveText('Spread in small spots');
  await expect(L.status(page)).toContainText('No area is big enough to outline.');
  await expect(page.locator('[data-role="locate-badge"]')).toHaveCount(0);
  await expect(page.locator('#locate-areas')).toHaveCount(0);
  await expect(page.locator('#btn-locate-clear')).toBeVisible();
  // dimmed: the overlay canvas is shown; the 1600 chosen pixels (4%) stay transparent, the rest carries the scrim
  const px = await page.evaluate(() => {
    const c = document.getElementById('locate-overlay'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let clear = 0; for (let k = 3; k < d.length; k += 4) if (d[k] === 0) clear++;
    return { hidden: c.hidden, vis: getComputedStyle(c).visibility, clear, total: d.length / 4 };
  });
  expect(px.hidden).toBe(false); expect(px.vis).toBe('visible');
  expect(px.clear / px.total).toBeGreaterThan(0.035); expect(px.clear / px.total).toBeLessThan(0.045);
  await expect(page.locator('#status')).toHaveText(`${hex} is spread in small spots. No area to outline`);
});

test('L8: F4 11 blocks: many-capped, 9 badges, "Outlining the 9 largest.", 9 names, counts all 11', async ({ page }) => {
  const t = truth('f4-11-blocks');
  await L.openFixture(page, 'f4-11-blocks');
  await L.recordStatus(page);
  const i = await L.select(page);
  await L.waitState(page, 'many-capped');
  const st = L.status(page);
  await expect(st).toHaveAttribute('data-regions', '11');
  await expect(page.locator('#locate-text')).toHaveText(`11 areas · ${t.coveredPercent}% of the photo`);
  await expect(st).toContainText('Outlining the 9 largest.');
  await expect(page.locator('[data-role="locate-badge"]')).toHaveText(['1', '2', '3', '4', '5', '6', '7', '8', '9']);
  await expect(page.locator('#locate-areas li')).toHaveCount(9);
  await expect(page.locator('#locate-areas li').first()).toContainText('area 1 of 9');
  const hex = await page.locator(`#palette-list li.swatch[data-index="${i}"]`).getAttribute('data-hex');
  await expect(page.locator('#status')).toHaveText(`Showing ${hex}: 11 areas, ${t.coveredPercent} percent of the photo. Outlining the 9 largest`);
});

test('L8: F4 14 blocks: the engine counts 12 (never more), still 9 badges; the two smallest are scattered', async ({ page }) => {
  const t = truth('f4-14-blocks');
  await L.openFixture(page, 'f4-14-blocks');
  await L.select(page);
  await L.waitState(page, 'many-capped');
  const st = L.status(page);
  await expect(st).toHaveAttribute('data-regions', '12');
  await expect(st).toHaveAttribute('data-covered', String(t.coveredPercent));
  await expect(page.locator('[data-role="locate-badge"]')).toHaveCount(9);
  await expect(page.locator('#locate-areas li')).toHaveCount(9);
  await expect(st).toHaveAttribute('data-scattered', 'true');          // 2 blocks (1.3 points) fell into the remainder
});

test.describe('L8c: optional hint (C6)', () => {
  const HINT = 'Different shade? Try more colors.';
  test('off by default: never renders, even when the scattered part is large', async ({ page }) => {
    await L.openFixture(page, 'f1-heavy-scatter');
    await L.select(page);
    await L.waitState(page, 'one');
    await expect(L.status(page)).toHaveAttribute('data-scattered', 'true');
    await expect(page.getByText(HINT)).toHaveCount(0);
    expect(await page.locator('#locate-status').evaluate((e) => e.textContent)).not.toContain('Different shade');
  });
  test.describe('flag on (config.js served with hint: true)', () => {
    test.beforeEach(async ({ page }) => {
      await page.route('**/js/app/config.js', async (route) => {
        const res = await route.fetch(); const body = await res.text();
        expect(body).toMatch(/hint:\s*false/);                         // fails loudly if Loom renames the flag
        await route.fulfill({ response: res, body: body.replace(/hint:\s*false/, 'hint: true') });
      });
    });
    test('over the threshold: renders after the status text, not focusable, no aria-live', async ({ page }) => {
      await L.openFixture(page, 'f1-heavy-scatter');                   // scattered 8% of a 20% swatch = 40% (threshold 30%)
      await L.select(page);
      await L.waitState(page, 'one');
      const h = page.getByText(HINT);
      await expect(h).toHaveCount(1);
      const info = await h.evaluate((e) => ({ tab: e.tabIndex, focusable: e.matches('a,button,input,select,textarea,[tabindex]'), live: !!e.closest('[aria-live]'), role: e.getAttribute('role'),
        after: !!(document.getElementById('locate-text').compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING), parentTag: e.parentElement.className }));
      expect(info.tab).toBe(-1); expect(info.focusable).toBe(false); expect(info.live).toBe(false); expect(info.role).toBeNull(); expect(info.after).toBe(true);
      await page.keyboard.press('Tab');
      expect(await page.evaluate(() => document.activeElement.textContent.includes('Different shade'))).toBe(false);
    });
    test('under the threshold (nothing scattered) it stays away', async ({ page }) => {
      await L.openFixture(page, 'f2-one-block');
      await L.select(page);
      await L.waitState(page, 'one');
      await expect(page.getByText(HINT)).toHaveCount(0);
    });
  });
});

test('L19: #status says, in order: result (L3), small spots (L7), whole photo (L10), took too long (L16); no live region or role in the locate view', async ({ page }) => {
  await L.openFixture(page, 'f1-three-blocks');
  await L.recordStatus(page);
  const i = await L.select(page);
  await L.waitState(page, 'many');
  const hex1 = await page.locator(`#palette-list li.swatch[data-index="${i}"]`).getAttribute('data-hex');
  // L7 on the same page: choose the F3 photo
  await expect(page.locator('#status')).toHaveText(`Showing ${hex1}: 3 areas, 19 percent of the photo`);
  await A.choose(page, L.fixture('f3-scattered'));
  await A.waitPalette(page);
  await L.setThreeColors(page);
  const j = await L.select(page);
  await L.waitState(page, 'small');
  const hex2 = await page.locator(`#palette-list li.swatch[data-index="${j}"]`).getAttribute('data-hex');
  await expect(page.locator('#status')).toHaveText(`${hex2} is spread in small spots. No area to outline`);
  await L.locateBtn(page, j).click();                                   // L10: press again
  await expect(page.locator('#status')).toHaveText('Showing the whole photo');
  await page.clock.install();
  await page.evaluate(async () => { const m = await import('/js/app/locate.js'); m.setModelBuilder(() => new Promise(() => {})); });
  await L.locateBtn(page, j).click();
  await L.waitState(page, 'preparing');
  await page.clock.fastForward(10_500);
  await L.waitState(page, 'timeout');
  await expect(page.locator('#status')).toHaveText('This took too long');
  const mine = (await L.said(page)).filter((s) => /^(Showing|#[0-9A-F]{6} is spread|This took)/.test(s));
  expect(mine).toEqual([`Showing ${hex1}: 3 areas, 19 percent of the photo`, `${hex2} is spread in small spots. No area to outline`, 'Showing the whole photo', 'This took too long']);
  const live = await page.evaluate(() => [...document.querySelectorAll('#locate-status, #locate-status *, #locate-overlay, #locate-outline, #locate-badges, #locate-badges *')]
    .filter((e) => e.hasAttribute('aria-live') || e.hasAttribute('role')).map((e) => e.id || e.tagName));
  expect(live, 'locate view elements with aria-live or role').toEqual([]);
});

// L24: every string the feature can put on the page, visible or hidden, in every state.
test('L24 + L8b: copy lint over every locate string (visible, hidden, aria) in every state', async ({ page }) => {
  await L.openFixture(page, 'f1-scattered');
  const strings = [];
  const grab = async (label) => {
    const s = await page.evaluate(() => {
      const out = [];
      const roots = [...document.querySelectorAll('#locate-status, #locate-overlay, #locate-outline, #locate-badges, #palette-list button[data-role="locate"]')];
      for (const r of roots) for (const e of [r, ...r.querySelectorAll('*')]) {
        for (const a of ['aria-label', 'aria-description', 'title', 'alt', 'aria-valuetext']) if (e.getAttribute(a)) out.push(e.getAttribute(a));
        if (![...e.childNodes].some((n) => n.nodeType === 1)) { if (e.textContent.trim()) out.push(e.textContent.trim()); }
        else for (const n of e.childNodes) if (n.nodeType === 3 && n.textContent.trim()) out.push(n.textContent.trim());
      }
      out.push(document.getElementById('status').textContent);
      return out;
    });
    strings.push(...s.map((t) => ({ label, t })));
  };
  await grab('idle');
  await L.select(page); await L.waitState(page, 'many'); await expect(page.locator('#status')).toContainText('Showing'); await grab('many');
  await page.clock.install();
  await page.evaluate(async () => { const m = await import('/js/app/locate.js'); m.setModelBuilder(() => new Promise(() => {})); });
  const oi = await L.swatchIndex(page);
  await L.locateBtn(page, oi).click(); await L.waitState(page, 'idle');   // the same button toggles off, press it again to start preparing
  await L.locateBtn(page, oi).click();
  await L.waitState(page, 'preparing'); await grab('preparing');
  await page.clock.fastForward(10_500); await L.waitState(page, 'timeout'); await grab('timeout');
  await page.evaluate(async () => { const m = await import('/js/app/locate.js'); m.setModelBuilder(() => { throw new Error('boom'); }); });
  await page.locator('#btn-locate-retry').click(); await L.waitState(page, 'error'); await grab('error');
  await page.evaluate(async () => { const m = await import('/js/app/locate.js'); m.setModelBuilder(); });
  await page.locator('#btn-locate-clear').click();
  await A.save(page);
  await page.goto('/#/library');
  await page.locator('[data-act=open]').first().click();
  await L.waitState(page, 'unavailable'); await grab('unavailable');

  const all = strings.filter((s) => s.t);
  const banned = [/region/i, /\bwe\b/i, /\b(mask|contour|pixel|k-?means|cluster|opencv|centroid|wasm|worker)s?\b/i, /\b(invalid|illegal|failed to|error occurred|you must)\b/i,
    /the color of/i, /is the color/i, /\bobjects?\b/i, /\bappears?\b/i, /!/];
  const hits = all.flatMap((s) => banned.filter((b) => b.test(s.t)).map((b) => `${s.label}: "${s.t}" matches ${b}`));
  expect(hits, 'banned words in locate strings').toEqual([]);
  const text = (label) => all.filter((s) => s.label === label).map((s) => s.t).join(' | ');
  for (const label of ['idle', 'preparing', 'error', 'unavailable']) expect(text(label), `"closest to" in ${label}`).toMatch(/closest to/);
  // status lines have no final period, full sentences do
  expect(text('many')).not.toMatch(/areas\.\s*(\||$)/);
  // singular and plural, from the real module
  const plural = await page.evaluate(async () => { const { COPY } = await import('/js/ui/copy.js'); return [0, 1, 2, 3].map((n) => COPY.locateAreas(n)); });
  expect(plural).toEqual(['0 areas', '1 area', '2 areas', '3 areas']);
});

test('L24: the photo and the swatch chips carry no text added by this feature', async ({ page }) => {
  await L.openFixture(page, 'f1-three-blocks');
  const chips = () => page.locator('#palette-list li.swatch .swatch__chip').evaluateAll((l) => l.map((e) => e.textContent.trim() + '|' + e.getAttribute('aria-label')));
  const before = await chips();
  await L.select(page); await L.waitState(page, 'many');
  expect(await chips()).toEqual(before);
  const stageText = await page.locator('#result-stage').evaluate((e) => e.innerText.replace(/\s+/g, ' ').trim());
  expect(stageText).toMatch(/^[1-3 ]*$/);                               // only the badge numbers
  expect(await page.locator('#result-photo').getAttribute('alt')).toBe('Your photo');
});

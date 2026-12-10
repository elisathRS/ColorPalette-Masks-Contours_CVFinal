// "Show in photo" (docs/ux-spec.md section 10, L1-L24 subset). Owner: Loom. Real app, real engine, fixture discs-on-brown (3 orange areas).
const path = require('node:path');
const { test, expect } = require('@playwright/test');
const A = require('./helpers/app.cjs');

const FIX = path.resolve(__dirname, '../fixtures/discs-on-brown.png');

async function open(page) {
  const logs = await A.openApp(page);
  await A.choose(page, FIX);
  await A.waitPalette(page);
  for (let n = 0; n < 3; n++) await page.locator('#stepper-k-minus').click();   // k = 3, as in the fixture's expectations
  await page.locator('#btn-update').click();
  await expect(page.locator('#palette-list li.swatch')).toHaveCount(3);
  await A.waitPalette(page);
  return logs;
}
// the orange swatch = the one whose button reports 3 areas
async function orangeIndex(page) {
  const hexes = await page.locator('#palette-list li.swatch').evaluateAll((l) => l.map((x) => x.dataset.hex));
  return hexes.findIndex((h) => { const n = parseInt(h.slice(1), 16); return (n >> 16) > 200 && ((n >> 8) & 255) > 100 && (n & 255) < 80; });
}

test('L1-L3, L4, L18: idle hint, select orange, overlay and badges', async ({ page }) => {
  const logs = await open(page);
  const btns = page.locator('#palette-list li.swatch button[data-role="locate"]');
  await expect(btns).toHaveCount(3);
  await expect(btns.first()).toHaveText('Show in photo');
  await expect(btns.first()).toHaveAttribute('aria-pressed', 'false');
  await expect(btns.first()).toHaveAttribute('aria-label', 'Show in photo for color 1');
  await expect(page.locator('#locate-status')).toHaveAttribute('data-state', 'idle');
  const i = await orangeIndex(page);
  const y0 = await page.locator('#palette-list li.swatch').nth(2).evaluate((e) => e.getBoundingClientRect().y);
  await btns.nth(i).click();
  const st = page.locator('#locate-status');
  await expect(st).toHaveAttribute('data-state', 'many');
  await expect(st).toHaveAttribute('data-regions', '3');
  await expect(page.locator('#view-result')).toHaveAttribute('data-locating', String(i));
  await expect(btns.nth(i)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#locate-text')).toHaveText(/^3 areas · \d+% of the photo$/);
  // outlines are really rendered (SVG has no .hidden property: the attribute must be gone)
  const ol = await page.evaluate(() => [...document.querySelectorAll('#locate-outline path')].map((p) => ({ d: getComputedStyle(p.ownerSVGElement).display, w: p.getBBox().width, cls: p.getAttribute('class') })));
  expect(ol.length).toBe(6); expect(ol.every((o) => o.d !== 'none' && o.w > 0)).toBe(true);
  expect(ol.slice(0, 3).every((o) => o.cls.includes('halo'))).toBe(true);
  await expect(page.locator('[data-role="locate-badge"]')).toHaveText(['1', '2', '3']);
  await expect(page.locator('#locate-areas li')).toHaveCount(3);
  await expect(page.locator('#locate-areas li').first()).toContainText('area 1 of 3');
  expect(await page.locator('#palette-list li.swatch').nth(2).evaluate((e) => e.getBoundingClientRect().y)).toBeCloseTo(y0, 0);
  // L4: alpha 0 inside a region, dim outside; the img has no filter
  const px = await page.evaluate(() => {
    const c = document.getElementById('locate-overlay'), g = c.getContext('2d');
    
    return { inside: g.getImageData(52, 52, 1, 1).data[3], outside: g.getImageData(10, 100, 1, 1).data[3], w: c.width };
  });
  expect(px.w).toBe(200); expect(px.inside).toBe(0); expect(px.outside).toBeGreaterThan(120);
  expect(await page.locator('#result-photo').evaluate((e) => getComputedStyle(e).filter)).toBe('none');
  // L5: overlay box equals the photo box
  const [b1, b2] = await Promise.all([page.locator('#result-photo').boundingBox(), page.locator('#locate-overlay').boundingBox()]);
  expect(Math.abs(b1.width - b2.width)).toBeLessThan(1.5); expect(Math.abs(b1.height - b2.height)).toBeLessThan(1.5);
  expect(logs).toEqual([]);
});

test('L9-L13: switch, toggle, tap photo, Clear, Esc, copy keeps selection', async ({ page }) => {
  await open(page);
  const btns = page.locator('#palette-list li.swatch button[data-role="locate"]');
  const i = await orangeIndex(page), j = i === 0 ? 1 : 0;
  await btns.nth(i).click();
  await btns.nth(j).click();                                    // switch directly
  await expect(btns.nth(i)).toHaveAttribute('aria-pressed', 'false');
  await expect(btns.nth(j)).toHaveAttribute('aria-pressed', 'true');
  await btns.nth(j).click();                                    // toggle off, focus stays
  await expect(page.locator('#view-result')).not.toHaveAttribute('data-locating', /.*/);
  await expect(btns.nth(j)).toBeFocused();
  await btns.nth(i).click();
  await page.locator('#palette-list li.swatch').nth(i).locator('.swatch__copy-rgb').click();   // copy does not clear
  await expect(btns.nth(i)).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#result-photo').click();                  // tap photo clears
  await expect(btns.nth(i)).toHaveAttribute('aria-pressed', 'false');
  await btns.nth(i).click();
  await page.locator('#btn-locate-clear').click();              // Clear moves focus to the color's button
  await expect(btns.nth(i)).toBeFocused();
  await btns.nth(i).click();
  await page.keyboard.press('Escape');
  await expect(btns.nth(i)).toHaveAttribute('aria-pressed', 'false');
  await expect(btns.nth(i)).toBeFocused();
  await expect(page.locator('#status')).toHaveText('Showing the whole photo');
});

test('L14-L15: Update clears, saved palette has no buttons and shows the note', async ({ page }) => {
  await open(page);
  const btns = page.locator('#palette-list li.swatch button[data-role="locate"]');
  await btns.nth(await orangeIndex(page)).click();
  await page.locator('#btn-update').click();
  await A.waitPalette(page);
  await expect(page.locator('#view-result')).not.toHaveAttribute('data-locating', /.*/);
  await A.save(page);
  await btns.nth(0).click();                                    // still works after Save
  await expect(btns.nth(0)).toHaveAttribute('aria-pressed', 'true');
  await page.goto('/#/library');
  await page.locator('[data-act=open]').first().click();
  await expect(page.locator('#locate-status')).toHaveAttribute('data-state', 'unavailable');
  await expect(page.locator('[data-role="locate"]')).toHaveCount(0);
});

test('L16-L17: slow builder times out, broken builder errors (fake clock)', async ({ page }) => {
  await open(page);
  const btns = page.locator('#palette-list li.swatch button[data-role="locate"]');
  await page.clock.install();
  await page.evaluate(async () => { const m = await import('/js/app/locate.js'); m.setModelBuilder(() => new Promise(() => {})); });
  await btns.first().click();
  await expect(page.locator('#locate-status')).toHaveAttribute('data-state', 'preparing');
  await expect(page.locator('#locate-text')).toHaveText('Finding the parts closest to this color…');
  await page.clock.fastForward(10_500);
  await expect(page.locator('#locate-status')).toHaveAttribute('data-state', 'timeout');
  await expect(page.locator('#locate-text')).toHaveText('This took too long. Try again.');
  await expect(btns.first()).toHaveAttribute('aria-pressed', 'false');
  await page.evaluate(async () => { const m = await import('/js/app/locate.js'); m.setModelBuilder(() => { throw new Error('boom'); }); });
  await page.locator('#btn-locate-retry').click();
  await expect(page.locator('#locate-status')).toHaveAttribute('data-state', 'error');
  await expect(page.locator('#btn-save')).toBeVisible();
});

// R1/L5 with F5: a JPEG carrying EXIF orientation 6 must be analysed and displayed the same way up.
test('EXIF orientation 6: analysis map and displayed photo share the same aspect', async ({ page }) => {
  await A.openApp(page);
  const buf = await page.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 200; c.height = 100;      // stored landscape, displayed portrait (rotate 90 cw)
    const g = c.getContext('2d'); g.fillStyle = '#e03030'; g.fillRect(0, 0, 100, 100); g.fillStyle = '#3030e0'; g.fillRect(100, 0, 100, 100);
    const jpg = new Uint8Array(await (await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.95))).arrayBuffer());
    const exif = [0xFF, 0xE1, 0, 30, 0x45, 0x78, 0x69, 0x66, 0, 0, 0x4D, 0x4D, 0, 0x2A, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0];
    exif[3] = exif.length - 2;
    return Array.from([...jpg.slice(0, 2), ...exif, ...jpg.slice(2)]);
  });
  await A.choose(page, { name: 'rot.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(buf) });
  await A.waitPalette(page);
  const r = await page.evaluate(async () => {
    const img = document.getElementById('result-photo');
    const m = await import('/js/app/locate.js'); const a = m.getAnalysis();
    return { img: img.naturalWidth / img.naturalHeight, map: a.width / a.height };
  });
  expect(r.img).toBeLessThan(1); expect(r.map).toBeLessThan(1);
});

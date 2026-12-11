// "Try a sample photo" on the start view: loads the bundled public/samples/nine-patch-quilt.jpg through the normal photo pipeline,
// and shows an error state with Try again when the download fails (every wait has a timeout and an error state).
const { test, expect } = require('@playwright/test');
const A = require('./helpers/app.cjs');
test.setTimeout(120_000);

test('sample photo: one click gives a palette named after the sample, no console errors', async ({ page }) => {
  const logs = await A.openApp(page);
  await expect(page.locator('#banner-engine')).toBeHidden({ timeout: A.ENGINE_MS });
  await page.getByRole('button', { name: 'Try a sample photo' }).click();
  await A.waitPalette(page);
  await expect(page.locator('#result-photo')).toBeVisible();
  await expect(page.locator('#input-name')).toHaveValue('Nine-patch quilt (sample)');
  expect((await A.readSwatches(page)).length).toBeGreaterThanOrEqual(4);
  expect(logs, logs.join('\n')).toEqual([]);
});

test('sample photo: failed download shows an error with Try again, which then works', async ({ page }) => {
  await A.openApp(page);
  await expect(page.locator('#banner-engine')).toBeHidden({ timeout: A.ENGINE_MS });
  let fail = true;
  await page.route('**/samples/nine-patch-quilt.jpg', (r) => (fail ? r.fulfill({ status: 404, body: '' }) : r.continue()));
  await page.locator('#btn-sample-photo').click();
  await expect(page.locator('#start-message')).toBeVisible();
  await expect(page.locator('#start-message')).toContainText('The sample photo didn’t load');
  await expect(page.locator('#btn-sample-photo')).not.toHaveAttribute('aria-disabled', 'true');
  fail = false;
  await page.locator('#btn-sample-retry').click();
  await A.waitPalette(page);
  await expect(page.locator('#input-name')).toHaveValue('Nine-patch quilt (sample)');
});

// ---- Round 2: loading banner, keyboard focus, timeout, double click, empty library entry, stale results ----
const SAMPLE_GLOB = '**/samples/nine-patch-quilt.jpg';
const activeId = (page) => page.evaluate(() => (document.activeElement && (document.activeElement.id || document.activeElement.tagName)) || 'none');
async function ready(page) {
  const logs = await A.openApp(page);
  await expect(page.locator('#banner-engine')).toBeHidden({ timeout: A.ENGINE_MS });
  return logs;
}

test('sample photo: loading banner with spinner is visible during a slow download', async ({ page }) => {
  await ready(page);
  let release;
  const gate = new Promise((r) => { release = r; });
  await page.route(SAMPLE_GLOB, async (r) => { await gate; await r.continue(); });
  await page.locator('#btn-sample-photo').click();
  const msg = page.locator('#start-message');
  await expect(msg).toBeVisible();
  await expect(msg).toHaveAttribute('data-state', 'sample-loading');
  await expect(msg).toContainText('Loading sample photo…');
  await expect(msg.locator('.spinner')).toBeVisible();
  await expect(page.locator('#btn-sample-photo')).toHaveAttribute('aria-disabled', 'true');
  release();
  await A.waitPalette(page);
  await expect(page.locator('#btn-sample-photo')).not.toHaveAttribute('aria-disabled', 'true');
});

test('sample photo: keyboard flow, focus lands on Try again after a failure and never falls to body', async ({ page }) => {
  await ready(page);
  await page.route(SAMPLE_GLOB, (r) => r.fulfill({ status: 404, body: '' }));
  await page.locator('#btn-sample-photo').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#start-message')).toHaveAttribute('data-state', 'sample-failed');
  await expect.poll(() => activeId(page)).toBe('btn-sample-retry');
  await page.keyboard.press('Enter');                       // route still failing: second failure
  await expect(page.locator('#start-message')).toHaveAttribute('data-state', 'sample-failed');
  await expect(page.locator('#btn-sample-retry')).toBeVisible();
  await expect.poll(() => activeId(page)).toBe('btn-sample-retry');
  expect(await page.evaluate(() => document.activeElement === document.body)).toBe(false);
});

test('sample photo: a hung request ends in sample-failed within the 10 s timeout', async ({ page }) => {
  const logs = await ready(page);
  await page.route(SAMPLE_GLOB, () => { /* never fulfilled */ });
  const t0 = Date.now();
  await page.locator('#btn-sample-photo').click();
  await expect(page.locator('#start-message')).toHaveAttribute('data-state', 'sample-loading');
  await expect(page.locator('#start-message')).toHaveAttribute('data-state', 'sample-failed', { timeout: 13_000 });
  const took = Date.now() - t0;
  expect(took, `failed after ${took} ms`).toBeGreaterThanOrEqual(9_000);
  expect(took).toBeLessThan(13_000);
  await expect(page.locator('#start-message')).toContainText('The sample photo didn’t load');
  await expect(page.locator('#btn-sample-photo')).not.toHaveAttribute('aria-disabled', 'true');
  await expect(page.locator('#btn-sample-retry')).toBeVisible();
  await expect(page.locator('#btn-sample-choose')).toBeVisible();
  expect(logs.filter((l) => !/net::ERR|Failed to load resource|abort/i.test(l)), logs.join('\n')).toEqual([]);
});

test('sample photo: a double click sends exactly one request', async ({ page }) => {
  await ready(page);
  let hits = 0;
  await page.route(SAMPLE_GLOB, async (r) => { hits++; await new Promise((s) => setTimeout(s, 800)); await r.continue(); });
  await page.locator('#btn-sample-photo').dblclick();
  await A.waitPalette(page);
  expect(hits).toBe(1);
});

test('sample photo: the empty library offers it and leads to the start view with a palette', async ({ page }) => {
  await A.openApp(page, '#/library');
  await expect(page.locator('#library-empty')).toBeVisible();
  let release; const gate = new Promise((r) => { release = r; });
  await page.route(SAMPLE_GLOB, async (r) => { await gate; await r.continue(); });
  await page.locator('#btn-empty-sample').click();
  await expect(page.locator('#view-start')).toBeVisible();          // visible while the sample loads
  expect(new URL(page.url()).hash).toBe('#/start');
  await expect(page.locator('#start-message')).toHaveAttribute('data-state', 'sample-loading');
  await expect.poll(() => activeId(page)).toBe('btn-sample-photo');
  release();
  await A.waitPalette(page);
  await expect(page.locator('#input-name')).toHaveValue('Nine-patch quilt (sample)');
});

for (const outcome of ['404', 'success']) {
  test(`sample photo: leaving for the library mid-load drops a late ${outcome} (no navigation back, no banner)`, async ({ page }) => {
    await ready(page);
    await page.route(SAMPLE_GLOB, async (r) => {
      await new Promise((s) => setTimeout(s, 2_500));
      if (outcome === '404') await r.fulfill({ status: 404, body: '' }); else await r.continue();
    });
    await page.locator('#btn-sample-photo').click();
    await expect(page.locator('#start-message')).toHaveAttribute('data-state', 'sample-loading');
    await page.locator('#nav-library').click();
    await expect(page.locator('#view-library')).toBeVisible();
    await page.waitForTimeout(5_000);                        // well past the delayed response
    expect(new URL(page.url()).hash).toBe('#/library');
    await expect(page.locator('#view-library')).toBeVisible();
    await expect(page.locator('#view-start')).toBeHidden();
    await expect(page.locator('#start-message')).toBeHidden();
    await expect(page.locator('#btn-sample-retry')).toHaveCount(0);
    await expect(page.locator('#btn-sample-photo')).not.toHaveAttribute('aria-disabled', 'true');
  });
}

test('sample photo: buttons are at least 44 px tall (touch target)', async ({ page }) => {
  await ready(page);
  await page.route(SAMPLE_GLOB, (r) => r.fulfill({ status: 404, body: '' }));
  const h = async (sel) => (await page.locator(sel).boundingBox()).height;
  expect(await h('#btn-sample-photo')).toBeGreaterThanOrEqual(44);
  await page.locator('#btn-sample-photo').click();
  await expect(page.locator('#btn-sample-retry')).toBeVisible();
  expect(await h('#btn-sample-retry'), 'Try again height').toBeGreaterThanOrEqual(44);
  expect(await h('#btn-sample-choose'), 'Choose photo height').toBeGreaterThanOrEqual(44);
});

test('sample photo: a 200 text/html response (not an image) ends in sample-failed, and Try again works after unrouting', async ({ page }) => {
  await ready(page);
  await page.route(SAMPLE_GLOB, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>x</title>' }));
  await page.locator('#btn-sample-photo').click();
  await expect(page.locator('#start-message')).toHaveAttribute('data-state', 'sample-failed');
  await expect(page.locator('#start-message')).toContainText('The sample photo didn’t load');
  await expect(page.locator('#btn-sample-photo')).not.toHaveAttribute('aria-disabled', 'true');
  await page.unroute(SAMPLE_GLOB);
  await page.locator('#btn-sample-retry').click();
  await A.waitPalette(page);
  await expect(page.locator('#input-name')).toHaveValue('Nine-patch quilt (sample)');
});

test.describe('sample photo: prefers-contrast', () => {
  test('quiet sample button is not underlined by default', async ({ page }) => {
    await page.emulateMedia({ contrast: 'no-preference' });
    await ready(page);
    expect(await page.evaluate(() => matchMedia('(prefers-contrast: more)').matches)).toBe(false);
    const deco = await page.locator('#btn-sample-photo').evaluate((e) => getComputedStyle(e).textDecorationLine);
    expect(deco).toBe('none');
  });
  test('quiet sample button is underlined under prefers-contrast: more', async ({ page }) => {
    await page.emulateMedia({ contrast: 'more' });
    await ready(page);
    expect(await page.evaluate(() => matchMedia('(prefers-contrast: more)').matches), 'engine supports prefers-contrast emulation').toBe(true);
    const deco = await page.locator('#btn-sample-photo').evaluate((e) => getComputedStyle(e).textDecorationLine);
    expect(deco).toContain('underline');
  });
});

test('sample photo: result photo alt says it is the sample, and resets for the next upload', async ({ page }) => {
  await ready(page);
  await page.locator('#btn-sample-photo').click();
  await A.waitPalette(page);
  await expect(page.locator('#result-photo')).toHaveAttribute('alt', 'Sample quilt photo');
  await page.goto('/');
  await expect(page.locator('#banner-engine')).toBeHidden({ timeout: A.ENGINE_MS });
  await A.choose(page, A.FIXTURE);
  await A.waitPalette(page);
  await expect(page.locator('#result-photo')).toHaveAttribute('alt', 'Your photo');
});

test('sample photo: after a sample upload in the same page the alt resets to "Your photo"', async ({ page }) => {
  await ready(page);
  await page.locator('#btn-sample-photo').click();
  await A.waitPalette(page);
  await expect(page.locator('#result-photo')).toHaveAttribute('alt', 'Sample quilt photo');
  await page.evaluate(() => { location.hash = '#/start'; });
  await expect(page.locator('#view-start')).toBeVisible();
  await A.choose(page, A.FIXTURE);
  await A.waitPalette(page);
  await expect(page.locator('#result-photo')).toHaveAttribute('alt', 'Your photo');
});

test('sample photo: Choose photo after a failure clears the banner, focuses Choose photo and opens the picker', async ({ page }) => {
  await ready(page);
  await page.route(SAMPLE_GLOB, (r) => r.fulfill({ status: 404, body: '' }));
  await page.locator('#btn-sample-photo').click();
  await expect(page.locator('#btn-sample-choose')).toBeVisible();
  const chooser = page.waitForEvent('filechooser', { timeout: 5_000 });
  await page.locator('#btn-sample-choose').click();
  await chooser;
  await expect(page.locator('#start-message')).toBeHidden();
  await expect(page.locator('#btn-sample-choose')).toHaveCount(0);
  await expect.poll(() => activeId(page)).toBe('btn-choose-photo');
});

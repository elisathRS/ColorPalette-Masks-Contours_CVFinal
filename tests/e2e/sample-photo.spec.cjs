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

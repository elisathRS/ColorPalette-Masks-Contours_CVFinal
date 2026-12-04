const { test, expect } = require('@playwright/test');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');

test('extract shows swatches and announces status', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Extract palette' }).click();
  await expect(page.getByRole('status')).toHaveText('Palette saved');          // auto-retrying: no sleeps
  await expect(page.getByRole('list', { name: 'Palette', exact: true }).getByRole('listitem')).toHaveText(['#E76F51', '#264653']);
  await expect(page.getByRole('listitem', { name: '#E76F51, 60 percent' })).toBeVisible();
});

test('saved palette survives a reload (IndexedDB)', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Extract palette' }).click();
  await expect(page.getByRole('status')).toHaveText('Palette saved');
  await page.reload();
  await expect(page.getByRole('list', { name: 'Saved palettes' }).getByRole('listitem')).toHaveText(['#E76F51 #264653']);
});

test('every test starts with an empty library (fresh context)', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('list', { name: 'Saved palettes' }).getByRole('listitem')).toHaveCount(0);
});

test('protocol.js (module) and the classic copy define identical constants', async () => {
  const dir = path.join(__dirname, '..', 'app');
  const esm = fs.readFileSync(path.join(dir, 'protocol.js'), 'utf8').replace(/export const (\w+)/g, 'exp.$1');
  const a = { exp: {} }; vm.runInNewContext(esm, a);
  const b = { self: {} }; vm.runInNewContext(fs.readFileSync(path.join(dir, 'protocol.classic.js'), 'utf8'), b);
  expect(b.self.PROTOCOL).toEqual(a.exp);
});

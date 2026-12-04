import { serve, browser, check, done } from '../../../_verify/lib.mjs';
const srv = await serve({ root: '.' });
const b = await browser(); const page = await b.newPage(); await page.goto(srv.url + '/index.html');
const status = () => page.waitForFunction(() => document.getElementById('status').textContent).then(() => page.textContent('#status'));
const focused = () => page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent ?? document.activeElement?.tagName);
// Keyboard only: Tab to "Delete Sunset", press Enter
await page.keyboard.press('Tab'); check(await focused() === 'Delete “Sunset”', 'Tab reaches the first Delete button with a specific accessible name');
await page.keyboard.press('Enter');
check(JSON.stringify(await page.evaluate(() => lib.items)) === '["Forest","Harbor"]', 'delete is immediate: no "Are you sure?" alert');
check(await page.isVisible('#toast') && (await page.textContent('#toast .msg')) === 'Deleted “Sunset”', 'toast names what was deleted');
check(/Deleted Sunset\. Undo available/.test(await status()), 'live region announces the delete and that Undo is available');
check(await focused() === 'Delete “Forest”', 'focus moves to the next item, not to <body>');
// Undo with the keyboard shortcut
await page.keyboard.press('Control+z');
check(JSON.stringify(await page.evaluate(() => lib.items)) === '["Sunset","Forest","Harbor"]', 'Ctrl+Z restores the palette in its original position');
check(await page.evaluate(() => document.activeElement.dataset.id) === 'a', 'the restored item gets focus (HIG: show the result of undo)');
check(/Restored Sunset/.test(await status()) && !(await page.isVisible('#toast')), 'live region announces the restore; toast hides');
// Undo button path
await page.getByRole('button', { name: 'Delete “Harbor”' }).click();
await page.getByRole('button', { name: 'Undo' }).click();
check(JSON.stringify(await page.evaluate(() => lib.items)) === '["Sunset","Forest","Harbor"]', 'the Undo button restores too');
// After the toast expires, the delete is committed and Undo is gone
await page.goto(srv.url + '/index.html?toastMs=300');
await page.getByRole('button', { name: 'Delete “Forest”' }).click();
await page.waitForFunction(() => !lib.pending, null, { timeout: 2000 });
check(await page.isHidden('#toast') && JSON.stringify(await page.evaluate(() => lib.items)) === '["Sunset","Harbor"]', 'after the toast times out, the delete is committed');
check(await page.evaluate(() => lib.undo()) === false, 'nothing left to undo after commit (predictable)');
await b.close(); await srv.close(); done();

import { serve, browser, check, done } from '../../../_verify/lib.mjs';
const srv = await serve({ root: '.' });
const b = await browser(); const ctx = await b.newContext(); const page = await ctx.newPage();
await page.goto(srv.url + '/index.html');
const client = await ctx.newCDPSession(page);
const QUOTA = 2 * 1024 * 1024;                                        // simulate a nearly full disk: 2 MB for this origin
await client.send('Storage.overrideQuotaForOrigin', { origin: srv.url, quotaSize: QUOTA });
const est = await page.evaluate(() => window.estimate()); console.log('estimate:', JSON.stringify(est));
// Observed in this Chromium: the override is ENFORCED on writes, but estimate() keeps reporting the normal quota.
// So assert behavior (writes fail), never estimate().
check(est.quota !== QUOTA, `estimate() does NOT reflect the CDP override (reports ${est.quota}); test the write failure instead`);
const results = [];
for (let i = 0; i < 20; i++) { const r = await page.evaluate((i) => window.saveThumb(i), i); results.push(r); if (r !== 'ok') break; }
console.log('saves:', results.join(','));
check(results.filter(r => r === 'ok').length >= 1, 'saves succeed while under quota');
check(results.at(-1) === 'QuotaExceededError', 'once full, the transaction aborts with QuotaExceededError (not a hang)');
check(/Storage is full/.test(await page.textContent('#status')), 'the UI shows the storage-full state with next steps');
await client.send('Storage.overrideQuotaForOrigin', { origin: srv.url });   // no quotaSize → reset override
check(await page.evaluate(() => window.saveThumb(99)) === 'ok', 'override removed: saving works again');
await b.close(); await srv.close(); done();

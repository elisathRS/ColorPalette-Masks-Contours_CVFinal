import { serve, browser, check, done } from '../../../_verify/lib.mjs';
const srv = await serve({ root: '.' });
const b = await browser(); const page = await b.newPage(); await page.goto(srv.url + '/index.html');
const inWorker = await page.evaluate(() => window.measure('extractInWorker'));
const onMain = await page.evaluate(() => window.measure('extractOnMainThread'));
console.log(JSON.stringify({ inWorker, onMain }));
check(inWorker.length === 0, 'budget met: 400 ms of work in the worker → 0 main-thread long tasks');
check(onMain.length >= 1 && onMain[0].duration >= 350, `the same work on the main thread → a ${onMain[0]?.duration} ms long task (budget violation detected)`);
await b.close(); await srv.close(); done();

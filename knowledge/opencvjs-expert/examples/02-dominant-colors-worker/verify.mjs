import { serve, browser, opencvPath, check, done } from '../../../_verify/lib.mjs';
const srv = await serve({ root: '.', mounts: { '/vendor/opencv-4.13.0/opencv.js': opencvPath() } });
const b = await browser(); const page = await b.newPage();
await page.goto(srv.url + '/index.html');
const expected = [['#E76F51', 0.4], ['#264653', 0.3], ['#2A9D8F', 0.2], ['#E9C46A', 0.1]];
const near = (h1, h2, tol = 4) => [1, 3, 5].every((i) => Math.abs(parseInt(h1.slice(i, i + 2), 16) - parseInt(h2.slice(i, i + 2), 16)) <= tol);
for (const colorSpace of ['rgb', 'lab']) {
  const r = await page.evaluate((cs) => window.extract({ k: 4, colorSpace: cs, attempts: 3 }), colorSpace);
  console.log(colorSpace, JSON.stringify(r.colors), 'ms=' + r.ms);
  check(r.type === 'result' && r.colors.length === 4, `${colorSpace}: 4 colors returned`);
  check(expected.every(([hex, share], i) => near(r.colors[i].hex, hex) && Math.abs(r.colors[i].share - share) < 0.01),
    `${colorSpace}: colors match the 4 painted colors (±4/channel) in share order 40/30/20/10 %`);
  check(r.sampled === 20000, `${colorSpace}: sampled all 200x100 pixels`);
}
const before = (await page.evaluate(() => window.info())).heapBytes;
for (let i = 0; i < 40; i++) await page.evaluate(() => window.extract({ k: 6, colorSpace: 'lab' }));
const after = (await page.evaluate(() => window.info())).heapBytes;
console.log('heap bytes before/after 40 runs:', before, after);
check(before > 0 && after === before, 'Wasm heap did not grow over 40 extractions (all Mats deleted)');
await b.close(); await srv.close(); done();

import { serve, browser, check, done } from '../../../_verify/lib.mjs';
const srv = await serve({ root: '.' });
const b = await browser(); const page = await b.newPage(); await page.goto(srv.url + '/index.html');
// Make a 3000×2000 PNG in the browser: left half #E76F51, right half #264653
const png = await page.evaluate(async () => {
  const c = new OffscreenCanvas(3000, 2000), g = c.getContext('2d');
  g.fillStyle = '#E76F51'; g.fillRect(0, 0, 1500, 2000); g.fillStyle = '#264653'; g.fillRect(1500, 0, 1500, 2000);
  return Array.from(new Uint8Array(await (await c.convertToBlob({ type: 'image/png' })).arrayBuffer()));
});
await page.setInputFiles('#file', { name: 'big.png', mimeType: 'image/png', buffer: Buffer.from(png) });
await page.waitForFunction(() => window.last);
const r = await page.evaluate(() => window.last); console.log(JSON.stringify(r));
check(r.source.width === 3000 && r.source.height === 2000, 'decoded source size known (3000×2000)');
check(r.w === 200 && r.h === 133, 'downscaled to maxSide 200 keeping aspect ratio (200×133)');
check(r.topLeft.join() === '231,111,81,255' && r.bottomRight.join() === '38,70,83,255', 'colors preserved away from the edge (RGBA order)');
check(r.thumbType === 'image/webp' && r.thumbSize > 0, 'thumbnail Blob is WebP');
check(r.transferable, 'ImageData.data.buffer is an ArrayBuffer (transferable to the worker)');
check(await page.textContent('#status') === 'Ready: 200×133', 'status text updated (aria-live region)');
await page.evaluate(() => { window.last = null; });
await page.setInputFiles('#file', { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
await page.waitForFunction(() => window.last);
check((await page.evaluate(() => window.last)).error === 'NOT_IMAGE', 'non-image file rejected with a friendly error');
await page.evaluate(() => { window.last = null; });
await page.setInputFiles('#file', { name: 'broken.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('not really a jpeg') });
await page.waitForFunction(() => window.last);
check((await page.evaluate(() => window.last)).error === 'DECODE_FAILED', 'corrupt image → DECODE_FAILED (no hang)');
// Drag & drop path, simulated with a DataTransfer
await page.evaluate(async (bytes) => {
  window.last = null; const dt = new DataTransfer(); dt.items.add(new File([new Uint8Array(bytes)], 'drop.png', { type: 'image/png' }));
  document.getElementById('drop').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
}, png);
await page.waitForFunction(() => window.last);
check((await page.evaluate(() => window.last)).w === 200, 'drop handler uses the same pipeline');
await b.close(); await srv.close(); done();

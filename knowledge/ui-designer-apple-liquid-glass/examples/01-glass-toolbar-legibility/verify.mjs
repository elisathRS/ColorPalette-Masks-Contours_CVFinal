import { serve, browser, check, done } from '../../../_verify/lib.mjs';
const srv = await serve({ root: '..' });
const b = await browser(); const ctx = await b.newContext({ viewport: { width: 600, height: 400 }, deviceScaleFactor: 1 });
const page = await ctx.newPage(); const cdp = await ctx.newCDPSession(page);
await page.goto(srv.url + '/01-glass-toolbar-legibility/index.html');
const lum = ([r, g, bb]) => { const f = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(bb); };
const ratio = (a, c) => { const [x, y] = [lum(a), lum(c)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const style = (sel, prop) => page.$eval(sel, (el, p) => getComputedStyle(el).getPropertyValue(p), prop);
const rgb = (s) => s.match(/\d+(\.\d+)?/g).slice(0, 3).map(Number);
// Background pixel just right of the "Library" label text (inside the glass, outside the glyphs), from a real screenshot.
async function labelContrast(photo) {
  await page.evaluate((p) => document.getElementById('photo').style.setProperty('--photo', p), photo);
  const box = await page.locator('#label').boundingBox();
  const png = await page.screenshot({ clip: { x: Math.round(box.x + box.width - 6), y: Math.round(box.y + box.height / 2), width: 1, height: 1 } });
  const px = await page.evaluate(async (bytes) => { const bmp = await createImageBitmap(new Blob([new Uint8Array(bytes)])); const c = new OffscreenCanvas(1, 1);
    const g = c.getContext('2d'); g.drawImage(bmp, 0, 0); return Array.from(g.getImageData(0, 0, 1, 1).data.slice(0, 3)); }, Array.from(png));
  return { bg: px, text: rgb(await style('#label', 'color')), ratio: ratio(px, rgb(await style('#label', 'color'))) };
}
const setMedia = (features) => cdp.send('Emulation.setEmulatedMedia', { features });

await setMedia([{ name: 'prefers-color-scheme', value: 'light' }]);
check((await style('.toolbar', 'backdrop-filter')).includes('blur(24px)'), 'light: toolbar is glass (backdrop-filter blur 24px)');
check(await style('.photo', 'backdrop-filter') === 'none', 'content layer (photo) has no glass');
const lw = await labelContrast('#ffffff'), lb = await labelContrast('#000000');
console.log('light over white', JSON.stringify(lw), 'light over black', JSON.stringify(lb));
check(lw.ratio >= 4.5 && lb.ratio >= 4.5, `light: label ≥ 4.5:1 over a white photo (${lw.ratio.toFixed(1)}) and a black photo (${lb.ratio.toFixed(1)})`);

await setMedia([{ name: 'prefers-color-scheme', value: 'dark' }]);
const dw = await labelContrast('#ffffff'), db = await labelContrast('#000000');
console.log('dark over white', JSON.stringify(dw), 'dark over black', JSON.stringify(db));
check(rgb(await style('body', 'color'))[0] > 200, 'dark: text tokens switch to light text');
check(dw.ratio >= 4.5 && db.ratio >= 4.5, `dark: label ≥ 4.5:1 over a white photo (${dw.ratio.toFixed(1)}) and a black photo (${db.ratio.toFixed(1)})`);

await setMedia([{ name: 'prefers-reduced-transparency', value: 'reduce' }]);
check(await style('.toolbar', 'backdrop-filter') === 'none' && rgb(await style('.toolbar', 'background-color')).join() === '255,255,255', 'reduce transparency → solid surface, no blur');
await setMedia([{ name: 'prefers-contrast', value: 'more' }]);
check(await style('.toolbar', 'backdrop-filter') === 'none', 'increase contrast → solid surface');
await setMedia([]);
const size = await page.locator('#extract').boundingBox();
check(size.height >= 44 && size.width >= 44, `buttons meet the 44×44 hit region (${Math.round(size.width)}×${Math.round(size.height)})`);
await page.keyboard.press('Tab');
check(/solid/.test(await style('#extract', 'outline-style')) && await page.evaluate(() => document.activeElement.id) === 'extract', 'keyboard focus shows a visible focus ring');
await page.screenshot({ path: 'screenshot-light.png' });
await b.close(); await srv.close(); done();

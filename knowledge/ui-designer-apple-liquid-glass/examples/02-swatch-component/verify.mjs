import { serve, browser, check, done } from '../../../_verify/lib.mjs';
const srv = await serve({ root: '..' });
const b = await browser(); const ctx = await b.newContext({ viewport: { width: 760, height: 420 }, deviceScaleFactor: 1 });
const page = await ctx.newPage(); await page.goto(srv.url + '/02-swatch-component/index.html');
const colors = await page.evaluate(() => window.colors);
const chips = page.locator('.swatch__chip');
// 1) True color: the pixel in the chip's top-left area equals the HEX exactly (no tint, blur or overlay)
async function exactPixels() { const exact = [];
for (let i = 0; i < colors.length; i++) {
  const box = await chips.nth(i).boundingBox();
  const png = await page.screenshot({ clip: { x: Math.round(box.x + 10), y: Math.round(box.y + 10), width: 1, height: 1 } });
  const px = await page.evaluate(async (bytes) => { const bmp = await createImageBitmap(new Blob([new Uint8Array(bytes)])); const c = new OffscreenCanvas(1, 1);
    const g = c.getContext('2d'); g.drawImage(bmp, 0, 0); return Array.from(g.getImageData(0, 0, 1, 1).data.slice(0, 3)); }, Array.from(png));
  exact.push(px.join() === colors[i].rgb.join());
} return exact; }
const exact = await exactPixels();
check(exact.every(Boolean), 'every swatch renders its exact RGB on screen (content is never tinted)');
// 2) Label contrast ≥ 4.5 (computed from the chip's text color vs its true color)
const lum = ([r, g, bb]) => { const f = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(bb); };
const textColors = await chips.evaluateAll(els => els.map(e => getComputedStyle(e).color.match(/\d+/g).slice(0, 3).map(Number)));
const ratios = textColors.map((t, i) => { const [x, y] = [lum(t), lum(colors[i].rgb)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); });
console.log('label ratios', ratios.map(r => r.toFixed(2)).join(' '));
check(ratios.every(r => r >= 4.5), 'HEX label ≥ 4.5:1 on every swatch (auto black/white)');
// 3) Accessible names, keyboard, status
check(await page.getByRole('button', { name: '#E76F51, 40 percent. Copy' }).count() === 1, 'accessible name = HEX + share + action (color is not the only cue)');
await page.keyboard.press('Tab'); await page.keyboard.press('Tab'); await page.keyboard.press('Enter');
check(await page.textContent('#status') === 'Copied #264653', 'keyboard: Tab to the 2nd swatch, Enter copies, status announced');
check(/solid/.test(await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle)), 'focused swatch shows a focus ring');
const h = (await chips.first().boundingBox()).height; check(h >= 44, `chip target ≥ 44 px tall (${h})`);
// 4) White swatch on a light background still has a visible boundary (hairline), and reduced motion removes the transition
check((await page.locator('.swatch').nth(2).evaluate(e => getComputedStyle(e).boxShadow)).includes('0px 0px 0px 1px'), 'white swatch keeps a 1px hairline boundary (WCAG 1.4.11)');
await page.emulateMedia({ reducedMotion: 'reduce' });
check((await chips.first().evaluate(e => getComputedStyle(e).transitionDuration)) === '0s', 'prefers-reduced-motion → no transition');
await page.emulateMedia({ reducedMotion: null, colorScheme: 'dark' });
check((await exactPixels()).every(Boolean) && (await page.evaluate(() => getComputedStyle(document.body).backgroundColor)) === 'rgb(0, 0, 0)', 'dark mode changes the chrome, not the swatch colors');
await page.screenshot({ path: 'screenshot-dark.png' });
await b.close(); await srv.close(); done();

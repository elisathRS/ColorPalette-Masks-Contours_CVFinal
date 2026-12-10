// "Show in photo": accessibility, motion, contrast modes, outline visibility, pixel integrity, alignment and layout stability
// (docs/ux-spec.md 10.10 L18, L20-L23; docs/ui-spec.md 8.5). Owner: Vera. Fixtures: tests/fixtures/make-locate-fixtures.mjs.
const { test, expect } = require('@playwright/test');
const AxeBuilder = require('@axe-core/playwright').default || require('@axe-core/playwright');
const A = require('./helpers/app.cjs');
const L = require('./helpers/locate.cjs');
const C = require('./helpers/contrast.cjs');

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
async function axe(page, label, { hover = false } = {}) {
  await L.settle(page);
  if (!hover) await page.mouse.move(0, 0);   // axe tests a resting page; the hover state has its own test below
  const r = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  const sum = r.violations.map((v) => `${v.id} (${v.impact}): ${v.help}\n   ` + v.nodes.slice(0, 4).map((n) => n.target.join(' ') + ' :: ' + (n.failureSummary || '').split('\n').slice(0, 3).join(' | ')).join('\n   '));
  expect(r.violations, `axe violations on ${label}:\n${sum.join('\n')}`).toEqual([]);
}
const seam = (page, mode) => page.evaluate(async (m) => {
  const mod = await import('/js/app/locate.js');
  mod.setModelBuilder(m === 'hang' ? () => new Promise(() => {}) : m === 'throw' ? () => { throw new Error('boom'); } : undefined);
}, mode);

for (const scheme of ['light', 'dark']) {
  test.describe(`axe on the locate states (${scheme})`, () => {
    test.use({ colorScheme: scheme });
    test.setTimeout(120_000);

    test('L20: idle, many (scattered line), preparing, timeout, error, unavailable', async ({ page }) => {
      await L.openFixture(page, 'f1-scattered');
      await axe(page, 'idle');
      const i = await L.select(page); await L.waitState(page, 'many');
      await axe(page, 'many with a color selected');
      await page.clock.install();
      await seam(page, 'hang');
      await L.locateBtn(page, i).click(); await L.waitState(page, 'idle');
      await L.locateBtn(page, i).click(); await L.waitState(page, 'preparing');
      await axe(page, 'preparing');
      await page.clock.fastForward(10_500); await L.waitState(page, 'timeout');
      await axe(page, 'timeout');
      await seam(page, 'throw');
      await page.locator('#btn-locate-retry').click(); await L.waitState(page, 'error');
      await axe(page, 'error');
      await seam(page, null);
      await page.locator('#btn-locate-clear').click();
      await A.save(page);
      await page.locator('#toast').waitFor({ state: 'detached', timeout: 10_000 }).catch(() => {});
      await page.goto('/#/library');
      await page.locator('[data-act=open]').first().click();
      await L.waitState(page, 'unavailable');
      await axe(page, 'unavailable (saved palette)');
    });

    test('L20: small spots (F3) and many-capped (F4)', async ({ page }) => {
      await L.openFixture(page, 'f3-scattered');
      await L.select(page); await L.waitState(page, 'small');
      await axe(page, 'small');
      await A.choose(page, L.fixture('f4-11-blocks')); await A.waitPalette(page); await L.setThreeColors(page);
      await L.select(page); await L.waitState(page, 'many-capped');
      await axe(page, 'many-capped');
    });
  });
}

// BUG (owner: Sable, css/app.css `.swatch__where:hover` + color var(--accent)): the unpressed "Show in photo" button on hover is accent blue on --fill-quiet:
// 4.37:1 in light (#0a66d6 on #e7e7e8) and 3.91:1 in dark (#4c9dff on #3c3d40), below 4.5:1 for 13 px text. test.fail keeps the test honest: it turns red
// (and must then lose its test.fail) when the hover color is fixed.
for (const scheme of ['light', 'dark']) {
  test(`L20/L23: hovered "Show in photo" button keeps 4.5:1 (${scheme})`, async ({ page }) => {
    test.fail(true, 'Known bug: hover background #e7e7e8 / #3c3d40 under accent text gives 4.37:1 / 3.91:1 (Sable, css/app.css .swatch__where:hover)');
    await page.emulateMedia({ colorScheme: scheme });
    await L.openFixture(page, 'f1-three-blocks');
    await page.locator('#palette-list li.swatch').nth(1).locator('button[data-role="locate"]').hover();
    await L.settle(page);
    const r = await new AxeBuilder({ page }).withTags(TAGS).include('#palette-list').analyze();
    expect(r.violations.map((v) => v.id + ': ' + v.nodes.map((n) => n.failureSummary).join(' ')), 'hovered locate button').toEqual([]);
  });
}

test('L20 + L21: ARIA wiring, 44 px targets, keyboard order and Space/Enter/Esc', async ({ page }) => {
  await L.openFixture(page, 'f1-three-blocks');
  const sizes = await page.locator('button[data-role="locate"]').evaluateAll((l) => l.map((b) => { const r = b.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; }));
  expect(sizes.length).toBe(3);
  for (const [w, h] of sizes) { expect(h).toBeGreaterThanOrEqual(44); expect(w).toBeGreaterThanOrEqual(44); }
  const i = await L.select(page); await L.waitState(page, 'many');
  for (const id of ['locate-overlay', 'locate-outline', 'locate-badges']) await expect(page.locator('#' + id)).toHaveAttribute('aria-hidden', 'true');
  await expect(L.locateBtn(page, i)).toHaveAttribute('aria-describedby', 'locate-text');
  await expect(L.locateBtn(page, i)).toHaveAttribute('aria-pressed', 'true');
  expect(await page.locator('#locate-text').count()).toBe(1);
  await page.locator('#btn-locate-clear').click();                                    // back to idle, focus on the color's button
  await expect(L.locateBtn(page, i)).toBeFocused();
  // keyboard only: chip -> Copy RGB -> Show in photo, per swatch
  await page.locator('#palette-list li.swatch').nth(0).locator('.swatch__chip').focus();
  const order = [];
  for (let n = 0; n < 3; n++) {
    order.push(await page.evaluate(() => { const a = document.activeElement; return a.matches('.swatch__chip') ? 'chip' : a.matches('.swatch__copy-rgb') ? 'rgb' : a.matches('[data-role="locate"]') ? 'locate' : a.id || a.tagName; }));
    await page.keyboard.press('Tab');
  }
  expect(order).toEqual(['chip', 'rgb', 'locate']);
  // now focus is on the second swatch's chip; go back to the first Show button with Shift+Tab, then press it
  await L.locateBtn(page, 0).focus();
  await page.keyboard.press('Space');
  await expect(L.locateBtn(page, 0)).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Enter');
  await expect(L.locateBtn(page, 0)).toHaveAttribute('aria-pressed', 'false');
  await page.keyboard.press('Enter');
  await expect(L.locateBtn(page, 0)).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(L.locateBtn(page, 0)).toHaveAttribute('aria-pressed', 'false');
  await expect(L.locateBtn(page, 0)).toBeFocused();
  // visible focus ring: a real outline of at least 2 px
  const ring = await L.locateBtn(page, 0).evaluate((b) => { const s = getComputedStyle(b); return { style: s.outlineStyle, w: parseFloat(s.outlineWidth), shadow: s.boxShadow }; });
  expect(ring.style !== 'none' && ring.w >= 2 || ring.shadow !== 'none', JSON.stringify(ring)).toBe(true);
  // no keyboard trap: Tab keeps moving
  const seen = new Set();
  for (let n = 0; n < 12; n++) { await page.keyboard.press('Tab'); seen.add(await page.evaluate(() => document.activeElement.id || document.activeElement.className)); }
  expect(seen.size).toBeGreaterThan(3);
});

test.describe('L22: reduced motion', () => {
  const dur = (s) => s.split(',').map((x) => parseFloat(x) * (x.trim().endsWith('ms') ? 1 : 1000));
  const probe = (page) => page.evaluate(() => {
    const q = (sel) => [...document.querySelectorAll(sel)].map((e) => { const s = getComputedStyle(e); return { sel, t: s.transitionDuration, d: s.transitionDelay, a: s.animationName, ad: s.animationDuration }; });
    return { overlay: q('#locate-overlay'), outline: q('#locate-outline, #locate-outline path'), badges: q('#locate-badges, [data-role="locate-badge"]'), status: q('#locate-status, #locate-status *'),
      running: document.getAnimations({ subtree: true }).filter((a) => a.playState === 'running').length };
  });
  test.describe('reduce', () => {
    test.use({ reducedMotion: 'reduce' });
    test('every transition and animation on the overlay, badges and status is 0, the dim appears at once', async ({ page }) => {
      await L.openFixture(page, 'f1-three-blocks');
      await L.select(page); await L.waitState(page, 'many');
      const p = await probe(page);
      for (const group of ['overlay', 'outline', 'badges', 'status']) for (const e of p[group]) {
        expect(Math.max(...dur(e.t)), `${group} ${e.sel} transition-duration ${e.t}`).toBe(0);
        expect(e.a === 'none' || Math.max(...dur(e.ad)) === 0, `${group} animation ${e.a} ${e.ad}`).toBe(true);
      }
      expect(await page.locator('#locate-overlay').evaluate((e) => getComputedStyle(e).opacity)).toBe('1');   // no fade: full strength immediately
      // the preparing indicator is static too
      await page.clock.install(); await seam(page, 'hang');
      const i = await L.swatchIndex(page);
      await L.locateBtn(page, i).click(); await L.waitState(page, 'idle'); await L.locateBtn(page, i).click(); await L.waitState(page, 'preparing');
      const q = await probe(page);
      expect(q.status.every((e) => Math.max(...dur(e.t)) === 0 && (e.a === 'none' || Math.max(...dur(e.ad)) === 0))).toBe(true);
      expect(await page.evaluate(() => document.getElementById('locate-status').getAnimations({ subtree: true }).filter((a) => a.playState === 'running').length)).toBe(0);
    });
  });
  test('motion allowed: the only transition is the 150 ms fade of the dim', async ({ page }) => {
    await L.openFixture(page, 'f1-three-blocks');
    await L.select(page); await L.waitState(page, 'many');
    const p = await probe(page);
    expect(Math.max(...dur(p.overlay[0].t))).toBeCloseTo(150, 0);
    for (const group of ['outline', 'badges']) for (const e of p[group]) expect(Math.max(...dur(e.t)), `${group} ${e.sel}`).toBe(0);
    for (const e of p.badges) expect(e.a).toBe('none');
  });
});

test.describe('L23: contrast and modes', () => {
  const measure = async (page, loc) => { await loc.evaluate((e) => e.scrollIntoView({ block: 'center' })); return (await C.measureText(page, loc)).min; };   // keep it clear of the sticky toolbar
  test.use({ bypassCSP: true });   // contrast.cjs measureText injects a style tag and decodes a screenshot (same as contrast-glass.spec)
  const dimAlpha = (page) => page.evaluate(() => { const c = document.getElementById('locate-overlay'); return c.getContext('2d').getImageData(1, c.height - 2, 1, 1).data[3] / 255; });
  const widths = (page) => page.evaluate(() => { const g = (c) => getComputedStyle(document.querySelector(c)); return { halo: parseFloat(g('.region-outline__halo').strokeWidth), core: parseFloat(g('.region-outline__line').strokeWidth), haloC: g('.region-outline__halo').stroke, coreC: g('.region-outline__line').stroke }; });

  for (const scheme of ['light', 'dark']) {
    test(`${scheme}: status text and badge text at least 4.5:1, outline black 4 px under white 2 px, dim 0.5-0.7, status is solid and not glass`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await L.openFixture(page, 'f1-three-blocks');
      await L.select(page); await L.waitState(page, 'many');
      expect(await measure(page, page.locator('#locate-text'))).toBeGreaterThanOrEqual(4.5);
      expect(await measure(page, page.locator('[data-role="locate-badge"]').first())).toBeGreaterThanOrEqual(4.5);
      const w = await widths(page);
      expect(w).toEqual({ halo: 4, core: 2, haloC: 'rgb(0, 0, 0)', coreC: 'rgb(255, 255, 255)' });
      const a = await dimAlpha(page); expect(a).toBeGreaterThan(0.5); expect(a).toBeLessThan(0.7);
      expect(await page.locator('#locate-status .glass, #locate-status.glass').count()).toBe(0);
      expect(await page.locator('#locate-status').evaluate((e) => [e, ...e.querySelectorAll('*')].map((x) => getComputedStyle(x).backdropFilter).filter((v) => v && v !== 'none'))).toEqual([]);
      // the badge is the only blue element on the photo and in the status chip (the plain Clear / Try again buttons use the app accent like every button)
      const blues = await page.evaluate(() => [...document.querySelectorAll('#locate-status .region-chip, #locate-status .region-chip *, #locate-outline path')].filter((e) => { const s = getComputedStyle(e); return [s.color, s.backgroundColor, s.stroke].some((c) => { const m = c.match(/\d+/g); return m && m.length >= 3 && +m[2] > 150 && +m[2] > +m[0] + 60 && +m[2] > +m[1] + 30; }); }).map((e) => e.className.baseVal ?? e.className));
      expect(blues, 'blue outside the badges').toEqual([]);
    });
  }
  test.describe('contrast: more', () => {
    test.use({ contrast: 'more' });
    test('dim about 0.72-0.75, thicker outline and badge ring, text still 4.5:1', async ({ page }) => {
      await L.openFixture(page, 'f1-three-blocks');
      expect(await page.evaluate(() => matchMedia('(prefers-contrast: more)').matches)).toBe(true);
      await L.select(page); await L.waitState(page, 'many');
      const a = await dimAlpha(page); expect(a).toBeGreaterThanOrEqual(0.7); expect(a).toBeLessThanOrEqual(0.8);
      const w = await widths(page); expect(w.halo).toBeGreaterThan(4); expect(w.core).toBeGreaterThan(2); expect(w.haloC).toBe('rgb(0, 0, 0)');
      expect(await measure(page, page.locator('#locate-text'))).toBeGreaterThanOrEqual(4.5);
      expect(await measure(page, page.locator('[data-role="locate-badge"]').first())).toBeGreaterThanOrEqual(4.5);
      expect(await page.locator('#locate-status .glass').count()).toBe(0);
    });
  });
  test('prefers-reduced-transparency: reduce (CDP): status stays a solid surface, the dim scrim is kept', async ({ page }) => {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-transparency', value: 'reduce' }] });
    await L.openFixture(page, 'f1-three-blocks');
    const supported = await page.evaluate(() => matchMedia('(prefers-reduced-transparency: reduce)').matches);
    expect(supported, 'this Chromium must honor the CDP prefers-reduced-transparency override, or the test proves nothing').toBe(true);
    await L.select(page); await L.waitState(page, 'many');
    const chip = await page.locator('#locate-status .region-chip').evaluate((e) => { const s = getComputedStyle(e); return { bg: s.backgroundColor, bf: s.backdropFilter }; });
    const alpha = chip.bg.startsWith('rgba') ? parseFloat(chip.bg.match(/[\d.]+/g)[3]) : 1;
    expect(alpha, `chip background ${chip.bg}`).toBe(1); expect(chip.bf === 'none' || !chip.bf).toBe(true);
    expect(await dimAlpha(page)).toBeGreaterThan(0.5);
    expect(await measure(page, page.locator('#locate-text'))).toBeGreaterThanOrEqual(4.5);
  });
  test.describe('forced colors', () => {
    test.use({ forcedColors: 'active' });
    test('status text and badge number stay readable (system colors), outline keeps black and white strokes', async ({ page }) => {
      await L.openFixture(page, 'f1-three-blocks');
      await L.select(page); await L.waitState(page, 'many');
      // measureText cannot make text transparent under forced colors (the UA overrides it), so compare the resolved system colors instead
      const cols = await page.evaluate(() => { const c = (e, p) => getComputedStyle(e)[p].match(/[\d.]+/g).map(Number); const t = document.getElementById('locate-text'), b = document.querySelector('[data-role="locate-badge"]');
        return { text: c(t, 'color'), chip: c(t.parentElement, 'backgroundColor'), badge: c(b, 'color'), badgeBg: c(b, 'backgroundColor') }; });
      expect(C.ratio(cols.text.slice(0, 3), cols.chip.slice(0, 3)), JSON.stringify(cols)).toBeGreaterThanOrEqual(4.5);
      expect(C.ratio(cols.badge.slice(0, 3), cols.badgeBg.slice(0, 3)), JSON.stringify(cols)).toBeGreaterThanOrEqual(4.5);
      expect(await page.locator('[data-role="locate-badge"]').first().textContent()).toBe('1');
      const w = await widths(page); expect(w.halo).toBeGreaterThanOrEqual(4); expect(w.core).toBeGreaterThanOrEqual(2);
      expect(await page.locator('#result-photo').evaluate((e) => getComputedStyle(e).forcedColorAdjust)).toBe('none');
    });
  });
});

// The two-tone outline must be seen over a white sky (black casing) and a black shadow (white core), sampled from the rendered pixels.
for (const [name, edge] of [['white-sky', 'casing'], ['black-shadow', 'core']]) {
  test(`L23: outline visible over the ${name} photo (${edge} carries it)`, async ({ page }) => {
    await L.openFixture(page, name);
    await L.select(page); await L.waitState(page, 'one');
    const px = await L.stagePixels(page);
    const scale = px.w / 200;                                              // label px -> screenshot px
    const y = Math.round((30 + 15) * scale);                               // a row through the block, above its badge
    const x0 = Math.round(30 * scale);                                     // the block's left edge (label x = 30)
    const row = []; for (let x = x0 - 12; x <= x0 + 12; x++) { const o = (y * px.w + x) * 4; row.push({ x, l: L.lum(px.data[o], px.data[o + 1], px.data[o + 2]), rgb: [px.data[o], px.data[o + 1], px.data[o + 2]] }); }
    const outside = row[0].l;                                              // 12 px outside: the dimmed photo
    const darkest = Math.min(...row.map((r) => r.l)), lightest = Math.max(...row.map((r) => r.l));
    expect(lightest, `white core in ${JSON.stringify(row.map((r) => r.rgb.join(',')))}`).toBeGreaterThan(0.85);
    expect(darkest, 'black casing').toBeLessThan(0.03);
    if (edge === 'casing') expect(L.ratio(darkest, outside), 'casing against the dimmed white sky').toBeGreaterThanOrEqual(3);
    else expect(L.ratio(lightest, outside), 'core against the black shadow').toBeGreaterThanOrEqual(3);
    // the outline never changes the photo's own colors inside the block (checked in 8.5 below)
  });
}

test('ui-spec 8.5: photo pixels unchanged where the color is lit (tolerance 0), the <img> has no filter, the dim really exists elsewhere', async ({ page }) => {
  await L.openFixture(page, 'f1-three-blocks');
  const imgBefore = await page.locator('#result-photo').evaluate((e) => ({ src: e.currentSrc, filter: getComputedStyle(e).filter, op: getComputedStyle(e).opacity, mb: getComputedStyle(e).mixBlendMode }));
  const off = await L.stagePixels(page);
  await L.select(page); await L.waitState(page, 'many');
  const on = await L.stagePixels(page);
  const imgAfter = await page.locator('#result-photo').evaluate((e) => ({ src: e.currentSrc, filter: getComputedStyle(e).filter, op: getComputedStyle(e).opacity, mb: getComputedStyle(e).mixBlendMode }));
  expect(imgAfter).toEqual(imgBefore); expect(imgAfter.filter).toBe('none'); expect(imgAfter.op).toBe('1'); expect(imgAfter.mb).toBe('normal');
  expect(on.w).toBe(off.w);
  const s = on.w / 200;
  const badges = await page.locator('[data-role="locate-badge"]').evaluateAll((l) => l.map((b) => { const r = b.getBoundingClientRect(), st = document.getElementById('result-stage').getBoundingClientRect(); return [r.x - st.x, r.y - st.y, r.width, r.height]; }));
  const nearBadge = (x, y) => badges.some(([bx, by, bw, bh]) => x > bx - 8 && x < bx + bw + 8 && y > by - 8 && y < by + bh + 8);
  let compared = 0, diff = 0;
  for (const [bx, by, bw, bh] of [[10, 10, 80, 60], [110, 20, 50, 40], [20, 120, 40, 20]]) {          // the three orange blocks, inset 4 label px (outline + bilinear edge)
    for (let y = Math.ceil((by + 4) * s); y < (by + bh - 4) * s; y += 2) for (let x = Math.ceil((bx + 4) * s); x < (bx + bw - 4) * s; x += 2) {
      if (nearBadge(x, y)) continue;
      const o = (y * on.w + x) * 4; compared++;
      if (on.data[o] !== off.data[o] || on.data[o + 1] !== off.data[o + 1] || on.data[o + 2] !== off.data[o + 2]) diff++;
    }
  }
  expect(compared).toBeGreaterThan(500);
  expect(diff, `${diff} of ${compared} lit pixels differ from the unmasked photo`).toBe(0);
  // guard against a vacuous test: a pixel of another color (brown background) is darker with the mask on
  const o = (Math.round(100 * s) * on.w + Math.round(100 * s)) * 4;
  expect(on.data[o]).toBeLessThan(off.data[o] * 0.6);
});

test.describe('layout: alignment, no horizontal scroll, no jump', () => {
  const geometry = (page) => page.evaluate(() => {
    const b = (id) => { const r = document.getElementById(id).getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; };
    return { photo: b('result-photo'), overlay: b('locate-overlay'), outline: b('locate-outline'), badges: b('locate-badges'), scrollW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth };
  });
  const aligned = (g) => { for (const k of ['overlay', 'outline', 'badges']) if (g[k][2] > 0) g[k].forEach((v, n) => expect(Math.abs(v - g.photo[n]), `${k}[${n}] ${g[k]} vs photo ${g.photo}`).toBeLessThanOrEqual(1)); };
  const cases = [['1280 px', { width: 1280, height: 800 }, false], ['320 px', { width: 320, height: 640 }, false], ['320 px and 200% text', { width: 320, height: 640 }, true], ['1280 px and 200% text', { width: 1280, height: 800 }, true]];
  const swatchY = (page) => page.locator('#palette-list li.swatch').evaluateAll((l) => l.map((e) => Math.round((e.getBoundingClientRect().y + scrollY) * 10) / 10));

  async function drive(page, vp, big, fixture, each) {            // idle -> many -> preparing -> timeout -> error -> idle, calling each(stateName)
    await page.setViewportSize(vp);
    await L.openFixture(page, fixture);
    if (big) await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
    await L.settle(page);
    await each('idle');
    const i = await L.select(page); await L.waitState(page, 'many'); await L.settle(page); await each('many');
    await page.clock.install(); await seam(page, 'hang');
    await L.locateBtn(page, i).click(); await L.waitState(page, 'idle');
    await L.locateBtn(page, i).click(); await L.waitState(page, 'preparing'); await each('preparing');
    await page.clock.fastForward(10_500); await L.waitState(page, 'timeout'); await each('timeout');
    await seam(page, 'throw'); await page.locator('#btn-locate-retry').click(); await L.waitState(page, 'error'); await each('error');
    await seam(page, null); await page.locator('#btn-locate-clear').click(); await L.waitState(page, 'idle'); await each('cleared');
  }
  for (const [label, vp, big] of cases) {
    test(`${label}: overlay, outline and badges share the photo box; no horizontal scroll in any state`, async ({ page }) => {
      await drive(page, vp, big, 'f1-scattered', async (state) => {
        const g = await geometry(page);
        expect(g.scrollW, `horizontal scroll in ${state}: ${g.scrollW} > ${g.clientW}`).toBeLessThanOrEqual(g.clientW);
        if (state === 'many') aligned(g);
        if (state === 'idle') expect(await page.locator('#locate-status').evaluate((e) => e.getBoundingClientRect().height), 'status line reserves at least 44 px in idle').toBeGreaterThanOrEqual(44);
      });
    });
    // KNOWN BUGS (owner: Sable CSS for the reserved height; Loom if an element is added in flow). Measured on the tree after Sable's reserved-row fix,
    // fixture locate-f1-scattered, swatch y against idle (1280 px is fixed and runs without test.fail):
    //   320 px:             `preparing` +8.6 px, `error` +2.6 px
    //   1280 px, 200% text: `error` +5.2 px
    //   320 px, 200% text:  `many` (with the scattered line) +72.4, `preparing` +49.8, `timeout` +4.8, `error` +82.8
    // ux-spec 10.2a / L18: the swatches must not move (+-1 px) in any state. test.fail turns red when fixed: remove it then.
    test(`L18: ${label}: swatches do not move in any state`, async ({ page }) => {
      if (label !== '1280 px') test.fail(true, 'Known bug L18: the status line grows (preparing indicator, error actions, scattered line at 200% text) and moves the swatches by 3 to 83 px. See comment above.');
      let y0 = null; const moved = [];
      await drive(page, vp, big, 'f1-scattered', async (state) => {
        const y = await swatchY(page); if (!y0) y0 = y;
        if (y.some((v, n) => Math.abs(v - y0[n]) > 1)) moved.push(`${state}: ${y0[0]} -> ${y[0]}`);
      });
      expect(moved, 'swatch y changed').toEqual([]);
    });
  }
  test('320 px and 200% text, small spots (F3) and many-capped (F4): aligned, no horizontal scroll', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await L.openFixture(page, 'f3-scattered');
    await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
    await L.select(page); await L.waitState(page, 'small'); await L.settle(page);
    let g = await geometry(page); aligned(g); expect(g.scrollW).toBeLessThanOrEqual(g.clientW);
    await A.choose(page, L.fixture('f4-14-blocks')); await A.waitPalette(page); await L.setThreeColors(page);
    await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
    await L.select(page); await L.waitState(page, 'many-capped'); await L.settle(page);
    g = await geometry(page); aligned(g); expect(g.scrollW).toBeLessThanOrEqual(g.clientW);
  });
});

// Iris is capping the contour simplification (approxPolyDP epsilon). Until that lands, an outline may cut into the lit area.
test('contour fidelity: no pixel of the chosen color lies more than 2 css px outside its outline', async ({ page }) => {
  await L.openFixture(page, 'f1-three-blocks');
  const i = await L.select(page); await L.waitState(page, 'many');
  const r = await page.evaluate(async (index) => {
    const m = await import('/js/app/locate.js'); const a = m.getAnalysis();
    const scale = document.getElementById('result-stage').getBoundingClientRect().width / a.width, tol = 2 / scale;
    const polys = a.regions[index].map((g) => g.points.map((v) => v + 0.5));
    const inside = (px, py, pts) => { let c = false; for (let k = 0, j = pts.length - 2; k < pts.length; j = k, k += 2) { const xi = pts[k], yi = pts[k + 1], xj = pts[j], yj = pts[j + 1]; if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) c = !c; } return c; };
    const dist = (px, py, pts) => { let best = Infinity; for (let k = 0, j = pts.length - 2; k < pts.length; j = k, k += 2) { const ax = pts[j], ay = pts[j + 1], dx = pts[k] - ax, dy = pts[k + 1] - ay, l2 = dx * dx + dy * dy; const t = l2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0; best = Math.min(best, Math.hypot(px - ax - t * dx, py - ay - t * dy)); } return best; };
    let lit = 0, bad = 0, worst = 0;
    for (let y = 0; y < a.height; y++) for (let x = 0; x < a.width; x++) {
      if (a.labelMap[y * a.width + x] !== index) continue; lit++;
      const px = x + 0.5, py = y + 0.5;
      if (polys.some((p) => inside(px, py, p))) continue;
      const d = Math.min(...polys.map((p) => dist(px, py, p))); worst = Math.max(worst, d * scale);
      if (d > tol) bad++;
    }
    return { lit, bad, worstCssPx: +worst.toFixed(2), scale: +scale.toFixed(2) };
  }, i);
  expect(r.lit).toBe(7600);
  expect(r.bad, `${r.bad} chosen-color pixels are more than 2 css px outside every outline (worst ${r.worstCssPx} px at scale ${r.scale})`).toBe(0);
});

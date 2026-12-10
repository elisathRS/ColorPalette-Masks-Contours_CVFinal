// Guards the reorganized "How it works" page (plan: journey diagram, one h2 per technology, recovery text = Repair text).
// Frozen names (plan §4): p.page__intro, ol.journey > li.journey__step, ol.step-list, aside.callout#privacy, nav.link-cards.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const nodePath = require('path');
const RESULTS = JSON.parse(fs.readFileSync(nodePath.join(__dirname, '..', '..', 'public', 'eval', 'results.json'), 'utf8'));

const norm = (s) => String(s).replace(/\s+/g, ' ').trim();
const H2_IDS = ['techniques', 'how-well', 'opencv', 'wasm', 'indexeddb', 'recover', 'where', 'a11y', 'credits'];
const H3_IDS = ['technique-kmeans', 'technique-masks', 'technique-contours', 'measures', 'score', 'results', 'wrong', 'lab', 'worker', 'memory', 'privacy-title', 'updates', 'safari'];
const OLD_IDS = ['page-how', 'opencv', 'kmeans', 'lab', 'wasm', 'worker', 'memory', 'indexeddb', 'privacy', 'updates', 'recover', 'where', 'a11y', 'credits'];

/** Recovery text on the page (ux-spec 7.1 row 6): h2#recover is a direct child of main, so walk its following siblings:
 *  intro = next p, steps = following ol.step-list, outro = ol.nextElementSibling (whitespace-normalized). */
async function pageRecovery(page) {
  return page.evaluate(() => {
    const n = (s) => s.replace(/\s+/g, ' ').trim();
    const h = document.getElementById('recover');
    const intro = h && h.nextElementSibling && h.nextElementSibling.tagName === 'P' ? h.nextElementSibling : null;
    const ol = intro && intro.nextElementSibling && intro.nextElementSibling.matches('ol.step-list') ? intro.nextElementSibling : null;
    const outro = ol && ol.nextElementSibling && ol.nextElementSibling.tagName === 'P' ? ol.nextElementSibling : null;
    return {
      intro: intro ? n(intro.textContent) : null,
      steps: ol ? [...ol.querySelectorAll(':scope > li')].map((li) => n(li.textContent)) : [],
      outro: outro ? n(outro.textContent) : null,
    };
  });
}

/** Safari note on the page: h3#safari title, next p = intro, following ol.step-list li = steps. */
async function pageSafari(page) {
  return page.evaluate(() => {
    const n = (s) => s.replace(/\s+/g, ' ').trim();
    const h = document.getElementById('safari');
    const intro = h.nextElementSibling; const ol = intro.nextElementSibling;
    return { title: n(h.textContent), intro: n(intro.textContent), steps: [...ol.querySelectorAll(':scope > li')].map((li) => n(li.textContent)) };
  });
}

/** Safari note in the running app: #repair-safari (hidden unless the library fails, so read textContent, not innerText). */
async function appSafari(page) {
  await page.goto('/');
  await expect(page.locator('#repair-safari li')).toHaveCount(3, { timeout: 30_000 });
  return page.evaluate(() => {
    const n = (s) => s.replace(/\s+/g, ' ').trim();
    const b = document.getElementById('repair-safari');
    const ps = b.querySelectorAll(':scope > p');
    return { title: n(ps[0].textContent), intro: n(ps[1].textContent), steps: [...b.querySelectorAll(':scope > ol > li')].map((li) => n(li.textContent)) };
  });
}

/** Recovery text in the running app's Repair sheet (#repair-help-body). */
async function appRecovery(page) {
  await page.goto('/');
  await page.locator('#btn-repair').click();
  await expect(page.locator('#repair-help-body li')).toHaveCount(7);
  return page.evaluate(() => {
    const n = (s) => s.replace(/\s+/g, ' ').trim();
    const b = document.getElementById('repair-help-body');
    return {
      intro: n(b.querySelector(':scope > p:first-child').textContent),
      steps: [...b.querySelectorAll('ol > li')].map((li) => n(li.textContent)),
      outro: n(b.querySelector(':scope > p:last-child').textContent),
    };
  });
}

function parity(a, b) {
  const diffs = [];
  if (a.intro !== b.intro) diffs.push(`intro: ${a.intro} | ${b.intro}`);
  if (a.outro !== b.outro) diffs.push(`outro: ${a.outro} | ${b.outro}`);
  if (a.steps.length !== b.steps.length) diffs.push(`step count ${a.steps.length} vs ${b.steps.length}`);
  a.steps.forEach((s, i) => { if (s !== b.steps[i]) diffs.push(`step ${i + 1}: ${s} | ${b.steps[i]}`); });
  return diffs;
}

test('(1) /how-it-works and /how-it-works.html return 200 with the page CSP', async ({ request }) => {
  for (const p of ['/how-it-works', '/how-it-works.html']) {
    const r = await request.get(p);
    expect(r.status(), p).toBe(200);
    expect(r.headers()['content-type']).toContain('text/html');
    const csp = r.headers()['content-security-policy'] || '';
    expect(csp, `${p} CSP`).toContain("default-src 'self'");
    expect(csp, `${p} CSP has no inline-script allowance`).not.toMatch(/script-src[^;]*'unsafe-inline'/);
    expect(csp, `${p} CSP has no eval`).not.toContain('unsafe-eval');
  }
});

for (const path of ['/how-it-works.html', '/how-it-works']) {
  test.describe(`How it works at ${path}`, () => {
    test('(2) main#page-how: header, lead, journey, then the h2/h3 outline in order', async ({ page }) => {
      await page.goto(path);
      await expect(page.locator('main#page-how.page')).toHaveCount(1);
      // Direct-child order of main.
      const kids = await page.evaluate(() => [...document.querySelector('main#page-how').children].map((el) => ({
        tag: el.tagName.toLowerCase(), cls: [...el.classList], id: el.id,
      })));
      const idx = (pred) => kids.findIndex(pred);
      const order = [
        idx((k) => k.cls.includes('page__back')),
        idx((k) => k.tag === 'h1'),
        idx((k) => k.cls.includes('page__lede')),
        idx((k) => k.cls.includes('page__intro')),
        idx((k) => k.tag === 'ol' && k.cls.includes('journey')),
        idx((k) => k.tag === 'h2' && k.id === 'opencv'),
        idx((k) => k.tag === 'h2' && k.id === 'recover'),
        idx((k) => k.tag === 'h3' && k.id === 'safari'),   // after the recovery outro, before "Where it runs"
        idx((k) => k.tag === 'h2' && k.id === 'where'),
      ];
      expect(order.every((i) => i >= 0), `missing header/lead/journey elements, positions ${order}`).toBe(true);
      expect([...order].sort((a, b) => a - b), `wrong order, positions ${order}`).toEqual(order);

      const journey = page.locator('main ol.journey');
      await expect(journey).toHaveAttribute('role', 'list');
      await expect(journey).toHaveAttribute('aria-label', 'The journey of one photo');
      await expect(journey.locator(':scope > li.journey__step')).toHaveCount(4);

      expect(await page.locator('main h2').evaluateAll((els) => els.map((e) => e.id)), 'h2 ids in order').toEqual(H2_IDS);
      // Exactly 9 h3 in main (ux-spec 11.2: 3 technique h3 + the 6 existing + 4 in 11.3), in this order (no unreviewed extra headings, none without an id).
      await expect(page.locator('main h3')).toHaveCount(13);
      // Safari block (log row 215): h3#safari, one p, ol.step-list with 3 items, at the END of section 6: right after the "Open the app" link p, right before h2#where.
      const shape = await page.evaluate(() => {
        const h = document.getElementById('safari'); const p = h.nextElementSibling; const ol = p && p.nextElementSibling;
        const prev = h.previousElementSibling; const rec = document.getElementById('recover');
        return { p: p && p.tagName, ol: !!ol && ol.matches('ol.step-list'), n: ol ? ol.querySelectorAll(':scope > li').length : -1,
          afterOpenApp: !!prev && prev.tagName === 'P' && !!prev.querySelector('a[href="/"]') && !!(rec.compareDocumentPosition(prev) & Node.DOCUMENT_POSITION_FOLLOWING),
          beforeWhere: !!ol && !!ol.nextElementSibling && ol.nextElementSibling.id === 'where' };
      });
      expect(shape, 'h3#safari block shape').toEqual({ p: 'P', ol: true, n: 3, afterOpenApp: true, beforeWhere: true });
      const h3 = await page.locator('main h3').evaluateAll((els) => els.map((e) => e.id));
      expect(h3, 'h3 ids in order').toEqual(H3_IDS);

      // Callout labelled by its own h3.
      const callout = page.locator('aside.callout#privacy');
      await expect(callout).toHaveCount(1);
      const lab = await callout.evaluate((el) => {
        const t = document.getElementById(el.getAttribute('aria-labelledby') || '');
        return { tag: t && t.tagName, inside: !!t && el.contains(t), text: t && t.textContent.trim() };
      });
      expect(lab.tag, 'aria-labelledby resolves to an H3').toBe('H3');
      expect(lab.inside).toBe(true);
      expect(lab.text).toBeTruthy();

      // Closing cards.
      const nav = page.locator('main nav.link-cards[aria-label="Where to next"]');
      await expect(nav).toHaveCount(1);
      await expect(nav.locator('a.link-card')).toHaveCount(2);
      expect(await nav.locator('a.link-card').evaluateAll((as) => as.map((a) => a.getAttribute('href')))).toEqual(['/', '/resources.html']);
      const closing = await page.evaluate(() => {
        const m = document.querySelector('main#page-how'); const n = m.querySelector('nav.link-cards');
        return n.parentElement === m && n === m.lastElementChild;
      });
      expect(closing, 'link cards close the page').toBe(true);
      await expect(page.locator('nav.page__toc')).toHaveCount(0);
    });

    test('(3) every old id still exists (except the dropped #what)', async ({ page }) => {
      await page.goto(path);
      const missing = await page.evaluate((ids) => ids.filter((i) => !document.getElementById(i)), OLD_IDS);
      expect(missing, 'old ids that vanished').toEqual([]);
      await expect(page.locator('#what')).toHaveCount(0);
      await expect(page.locator('#kmeans')).toHaveJSProperty('tagName', 'LI');
    });

    test('(4) recovery text on the page equals the Repair sheet, word for word', async ({ page, context }) => {
      await page.goto(path);
      const onPage = await pageRecovery(page);
      expect(onPage.steps.length, '#recover ol.step-list li count').toBe(7);
      const app = await appRecovery(await context.newPage());
      expect(app.steps.length).toBe(7);
      expect(parity(onPage, app), 'page vs Repair differences').toEqual([]);
    });

    test('(4b) negative control: one mutated string makes the parity check fail', async ({ page, context }) => {
      await page.route(`**${path}`, async (route) => {
        const res = await route.fetch();
        const body = (await res.text()).replace('<strong>Reset app data</strong>', '<strong>Reset the library</strong>');
        await route.fulfill({ response: res, body });
      });
      await page.goto(path);
      const onPage = await pageRecovery(page);
      const app = await appRecovery(await context.newPage());
      // Meaningful only when the page really has the 7 steps (else any diff is vacuous), and the mutation must then be detected.
      expect(onPage.steps.length, 'page has 7 recovery steps, so the control is not vacuous').toBe(7);
      expect(parity(onPage, app).length, 'mutated page must differ from Repair').toBeGreaterThan(0);
      // And the control itself must catch a mutation in a copy of the Repair text.
      const mutated = { ...app, steps: app.steps.map((s, i) => (i === 5 ? s.replace('Reset app data', 'Reset the library') : s)) };
      expect(parity(app, mutated).length, 'parity() detects a changed step').toBeGreaterThan(0);
      expect(parity(app, { ...app, steps: [...app.steps] }), 'parity() accepts identical text').toEqual([]);
    });

    test('(4c) Safari note on the page equals #repair-safari in the app (title, intro, 3 steps)', async ({ page, context }) => {
      await page.goto(path);
      const onPage = await pageSafari(page);
      expect(onPage.steps.length, '#safari ol.step-list li count').toBe(3);
      const app = await appSafari(await context.newPage());
      expect(app.steps.length).toBe(3);
      expect(onPage, 'page vs Repair Safari note').toEqual(app);
    });

    test('(4d) negative control: a mutated Safari step on the page makes (4c) fail', async ({ page, context }) => {
      await page.route(`**${path}`, async (route) => {
        const res = await route.fetch();
        const body = (await res.text()).replace('<strong>Reload the page.</strong> Then check', '<strong>Reload the page.</strong> Now check');
        await route.fulfill({ response: res, body });
      });
      await page.goto(path);
      const onPage = await pageSafari(page);
      expect(onPage.steps.length, 'not vacuous: page has 3 steps').toBe(3);
      const app = await appSafari(await context.newPage());
      expect(onPage.steps[0], 'mutation reached the page').toContain('Now check');
      expect(onPage).not.toEqual(app);
    });

    test('(5) strict CSP hygiene: no inline style/script, no external loads, no glass in main', async ({ page }) => {
      await page.goto(path);
      await expect(page.locator('[style]')).toHaveCount(0);
      await expect(page.locator('script:not([src])')).toHaveCount(0);
      const ext = await page.evaluate(() => [...document.querySelectorAll('script[src], link[href], img[src], iframe[src], source[src], video[src], audio[src]')]
        .map((el) => el.getAttribute('src') || el.getAttribute('href'))
        .filter((u) => u && !u.startsWith('data:') && new URL(u, location.href).origin !== location.origin));
      expect(ext, 'external src/href loads').toEqual([]);
      await expect(page.locator('main .glass')).toHaveCount(0);
    });

    test('(6) targets: standalone links >= 44 px tall; inline links sit in a sentence (WCAG 2.5.8 inline exception)', async ({ page }) => {
      await page.goto(path);
      const links = await page.$$eval('main a[href]', (as) => as.filter((a) => !(document.getElementById('how-well').compareDocumentPosition(a) & Node.DOCUMENT_POSITION_FOLLOWING && document.getElementById('opencv').compareDocumentPosition(a) & Node.DOCUMENT_POSITION_PRECEDING)).map((a) => {
        const p = a.closest('p');
        const around = p ? p.textContent.replace(a.textContent, '').replace(/\s+/g, ' ').trim().length : 0;
        return {
          href: a.getAttribute('href'), h: a.getBoundingClientRect().height,
          standalone: a.matches('a.link-card, a.page__back'), inlineInP: !!p && around > 0,
        };
      }));
      expect(links.length).toBeGreaterThan(0);
      const standalone = links.filter((l) => l.standalone);
      // Exact link counts are a DELIBERATE guard against unreviewed links: adding a link to the page must fail here until
      // someone checks its target size, wording and destination, then updates these numbers on purpose.
      expect(standalone.length, 'a.page__back + 2 a.link-card').toBe(3);
      expect(standalone.filter((l) => l.h < 44), 'standalone links shorter than 44 px').toEqual([]);
      const rest = links.filter((l) => !l.standalone);
      expect(rest.length, 'inline links: 3 jump links, See the four steps, Open the app, Resources page').toBe(6);
      expect(rest.filter((l) => !l.inlineInP), 'non-standalone links must be inside a p with text around them').toEqual([]);
      // Inline links are 20 px line boxes; WCAG 2.5.8 exempts targets inside a sentence, so no height floor is asserted for them.
    });

    test('(5b) copy facts (ux-spec 7.4), no "we"/"our", OpenCV step list shape', async ({ page }) => {
      await page.goto(path);
      const text = norm(await page.locator('main').innerText());
      for (const f of ['200 pixels', 'about 11 MB', '30 seconds', 'about 20 seconds', 'Reset app data']) expect(text, `fact "${f}"`).toContain(f);
      expect(text.match(/\b(we|our)\b/gi) || [], 'first-person words in main text').toEqual([]);
      const lists = await page.evaluate(() => {
        const ol = document.querySelector('main ol.step-list');
        const h = (id) => document.getElementById(id);
        return {
          n: ol.querySelectorAll(':scope > li').length,
          secondId: ol.querySelectorAll(':scope > li')[1].id,
          between: !!(h('opencv').compareDocumentPosition(ol) & Node.DOCUMENT_POSITION_FOLLOWING) && !!(h('wasm').compareDocumentPosition(ol) & Node.DOCUMENT_POSITION_PRECEDING),
        };
      });
      expect(lists.n, 'first ol.step-list li count').toBe(4);
      expect(lists.secondId, 'second li id').toBe('kmeans');
      expect(lists.between, 'first step list lies between #opencv and #wasm').toBe(true);
    });

    test('(7a) no horizontal scroll at 320 px wide (WCAG 1.4.10 Reflow)', async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 640 });
      await page.goto(path);
      const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
      expect(m.sw, `scrollWidth ${m.sw} > clientWidth ${m.cw}`).toBeLessThanOrEqual(m.cw);
    });

    test('(7b) 200% text at 1280x800: no horizontal scroll, every link visible (WCAG 1.4.4 Resize text)', async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.goto(path);
      // NOTE: this scales the root font-size, i.e. only rem-based sizes. It is a PROXY for WCAG 1.4.4, not full proof
      // (px-sized text, and real browser zoom / text-only zoom, are not covered).
      await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
      const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
      expect(m.sw, `scrollWidth ${m.sw} > clientWidth ${m.cw}`).toBeLessThanOrEqual(m.cw);
      const hidden = await page.$$eval('main a[href]', (as) => as.filter((a) => { const r = a.getBoundingClientRect(); const cs = getComputedStyle(a); return r.width < 1 || r.height < 1 || cs.visibility === 'hidden' || cs.display === 'none' || r.right > document.documentElement.clientWidth + 1 || r.left < -1; }).map((a) => a.getAttribute('href')));
      expect(hidden, 'links clipped or hidden at 200% text').toEqual([]);
    });

    test('(6b) keyboard focus on an inline link shows a visible outline', async ({ page }) => {
      await page.goto(path);
      const inline = page.locator('main p a[href]').first();
      await inline.focus();
      await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Tab'); // real keyboard focus so :focus-visible matches
      await expect(inline).toBeFocused();
      const o = await inline.evaluate((a) => { const cs = getComputedStyle(a); return { style: cs.outlineStyle, w: parseFloat(cs.outlineWidth) }; });
      expect(o.style, 'outline-style on focused inline link').not.toBe('none');
      expect(o.w, 'outline width').toBeGreaterThanOrEqual(2);
    });

    test('(8) journey tiles: one row at 1280 px, one column at 320 px', async ({ page }) => {
      const boxes = async () => page.$$eval('main ol.journey > li.journey__step', (els) => els.map((e) => { const r = e.getBoundingClientRect(); return { x: Math.round(r.left), y: Math.round(r.top + scrollY) }; }));
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.goto(path);
      const wide = await boxes();
      expect(wide.length).toBe(4);
      expect(new Set(wide.map((b) => b.y)).size, `tiles share one row: ${JSON.stringify(wide)}`).toBe(1);
      expect(new Set(wide.map((b) => b.x)).size, 'four distinct columns').toBe(4);
      await page.setViewportSize({ width: 320, height: 640 });
      const narrow = await boxes();
      expect(new Set(narrow.map((b) => b.x)).size, `one column: ${JSON.stringify(narrow)}`).toBe(1);
      expect(new Set(narrow.map((b) => b.y)).size, 'four rows').toBe(4);
    });

    test('(9) loads with 0 console errors, page errors, CSP violations or failed requests', async ({ page }) => {
      const problems = [];
      page.on('console', (m) => { if (m.type() === 'error' || /content security policy|refused to/i.test(m.text())) problems.push('console: ' + m.text()); });
      page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
      page.on('requestfailed', (r) => problems.push('requestfailed: ' + r.url()));
      await page.addInitScript(() => {
        window.__csp = [];
        document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI));
      });
      const resp = await page.goto(path);
      expect(resp.status()).toBe(200);
      await expect(page.locator('h1')).toHaveText('How it works');
      expect(await page.evaluate(() => window.__csp), 'CSP violations').toEqual([]);
      expect(problems).toEqual([]);
    });
  });
}

// ---- "How well it works" (ux-spec 11.3): static section generated by tests/eval/build-page.mjs from public/eval/results.json ----
// Display rules repeated here on purpose (independent of the generator): whole percent, one decimal for patches, "1 patch" only at exactly 1.0.
const dec1 = (n) => String(Math.round(n * 10) / 10);
const patchesText = (n) => (dec1(n) === '1' ? '1 patch' : `${dec1(n)} patches`);

for (const path of ['/how-it-works.html', '/how-it-works']) {
  test.describe(`How well it works at ${path}`, () => {
    test('(10) every number in the section equals results.json (rounded the same way)', async ({ page }) => {
      await page.goto(path);
      const s = RESULTS.summary;
      const txt = async (sel) => norm(await page.locator(sel).innerText());
      const sc = page.locator('dl.score .score__item');
      await expect(sc).toHaveCount(3);
      expect(norm(await sc.nth(0).innerText())).toBe(`Palette accuracy ${Math.round(s.paletteAccuracyPct)}% ${dec1(s.foundColors)} of ${s.trueColors} true colors found, on average over ${s.runsPerImage} runs`);
      expect(norm(await sc.nth(1).innerText())).toBe(`Patch count error ${dec1(s.countMae)} ${dec1(s.countMae) === '1' ? 'patch' : 'patches'} on average across ${s.countedColors} images`);
      expect(norm(await sc.nth(2).innerText())).toBe(`Exact patch counts ${Math.round(s.countExactPct)}% ${dec1(s.countExactN)} of ${s.countedColors} images counted exactly, on average over ${s.runsPerImage} runs`);
      expect(await txt('#how-well + p')).toContain(`run on ${s.imageCount} test images. Each image was run ${s.runsPerImage} times, and the numbers are averages over those runs.`);
      expect(await txt('#measures + dl')).toContain(`averaged over ${s.runsPerImage} runs`);
      expect(await txt('#measures + dl')).toContain(`within ${RESULTS.deltaELimit.toFixed(1)} ΔE`);
      expect(await txt('#results-table caption')).toBe(`Results for each of the ${s.imageCount} test images.`);
      const src = await txt('#source');
      expect(src).toContain(`${RESULTS.settings.k} colors`);
      expect(src).toContain(`${RESULTS.settings.photoSize} pixel photos`);
      // table rows
      const rows = page.locator('#results-table tbody tr');
      expect(await rows.count(), 'at least 24 rows').toBeGreaterThanOrEqual(24);
      await expect(rows).toHaveCount(RESULTS.images.length);
      for (let i = 0; i < RESULTS.images.length; i++) {
        const img = RESULTS.images[i];
        const cells = await rows.nth(i).evaluate((tr) => [tr.querySelector('th .results-table__name').textContent, ...[...tr.querySelectorAll('td')].map((td) => (td.querySelector('.results-table__result') || td).textContent)].map((t) => t.replace(/\s+/g, ' ').trim()));
        const miss = img.missedColors;
        let missed = `Missed ${miss} ${miss === 1 ? 'color' : 'colors'}`;
        if (!Number.isInteger(img.found)) {
          const about = Math.round(img.total - img.found);
          missed = img.found >= img.total - 0.5 ? 'Missed a color in some runs' : `Missed about ${about} ${about === 1 ? 'color' : 'colors'}`;
        }
        const label = { ok: 'All colors found, counts right', 'counts-off': 'All colors found, patch counts off', missed, 'missed-and-counts-off': `${missed}, counts off` }[img.status];
        expect(cells, `row ${i + 1} ${img.id}`).toEqual([img.name, String(img.total), `${dec1(img.found)} of ${img.total}`, patchesText(img.countMae), label]);
      }
      // summary sums agree with the rows (the generator trusts results.json; this catches a hand-edited file)
      expect(RESULTS.images.reduce((a, i) => a + i.total, 0)).toBe(s.trueColors);
      expect(Math.round(RESULTS.images.reduce((a, i) => a + i.found, 0))).toBe(Math.round(s.foundColors));
      // no leftover template braces anywhere in main text
      const main = await page.locator('main').innerText();
      expect(main, 'no { or } left in main text').not.toMatch(/[{}]/);
    });

    test('(10b) section shape: heading order, ids, cards, source link', async ({ page }) => {
      await page.goto(path);
      const shape = await page.evaluate(() => {
        const ids = [...document.querySelectorAll('#how-well ~ *')].slice(0, 80).map((e) => e.id).filter(Boolean);
        const sec = ids.slice(0, ids.indexOf('opencv'));
        return {
          sec,
          h4: [...document.querySelectorAll('article.fail-card h4')].map((h) => h.id),
          labelled: [...document.querySelectorAll('article.fail-card')].map((a) => a.getAttribute('aria-labelledby')),
          limitsClass: document.getElementById('limits').className,
          roles: [...document.querySelectorAll('#results-table [role]')].length > 30,
          th: [...document.querySelectorAll('#results-table th')].every((t) => t.hasAttribute('scope')),
          why: [...document.querySelectorAll('a.results-table__why')].map((a) => a.getAttribute('href')),
          back: [...document.querySelectorAll('a.fail-card__back')].map((a) => a.getAttribute('href')),
        };
      });
      for (const id of ['measures', 'score', 'results', 'results-table', 'limits', 'wrong', 'wrong-1', 'wrong-2', 'source']) expect(shape.sec, `id ${id} in section`).toContain(id);
      expect(shape.h4).toEqual(['wrong-1-title', 'wrong-2-title']);
      expect(shape.labelled).toEqual(['wrong-1-title', 'wrong-2-title']);
      expect(shape.limitsClass).toBe('note');
      expect(shape.roles).toBe(true);
      expect(shape.th).toBe(true);
      // rows are in image order, cards in failures[] order: derive the expected link per row
      const tableOrder = RESULTS.images.map((i) => RESULTS.failures.findIndex((f) => f.imageId === i.id)).filter((n) => n >= 0).map((n) => `#wrong-${n + 1}`);
      expect(shape.why).toEqual(tableOrder);
      expect(shape.back).toEqual(['#results-table', '#results-table']);
      // failure titles and why text are verbatim from results.json
      const cards = page.locator('article.fail-card');
      for (let i = 0; i < 2; i++) {
        expect(norm(await cards.nth(i).locator('h4').innerText())).toBe(norm(RESULTS.failures[i].title));
        expect(norm(await cards.nth(i).locator('dl.fail-card__facts dd').last().innerText())).toBe(norm(RESULTS.failures[i].why));
      }
      // the two "See why" rows are the failure images
      const whyRows = await page.$$eval('#results-table tbody tr', (trs) => trs.filter((t) => t.querySelector('a.results-table__why')).map((t) => t.querySelector('.results-table__name').textContent));
      const failIds = new Set(RESULTS.failures.map((f) => f.imageId));
      expect(whyRows).toEqual(RESULTS.images.filter((i) => failIds.has(i.id)).map((i) => i.name));
    });

    test('(10c) each swatch computed background equals its HEX text; data-text gives readable contrast', async ({ page }) => {
      await page.goto(path);
      const sw = await page.$$eval('article.fail-card li.swatch', (els) => els.map((li) => {
        const chip = li.querySelector('.swatch__chip'); const cs = getComputedStyle(chip);
        const hex = li.querySelector('.swatch__hex').textContent.trim();
        return { hex, bg: cs.backgroundColor, fg: cs.color, text: li.dataset.text };
      }));
      expect(sw.length).toBeGreaterThanOrEqual(6);
      // every card swatch (HEX, share, accessible name) and both answer texts come from results.json
      const pc = (x) => Math.round(x * 100);
      const cardsData = await page.$$eval('article.fail-card', (cs) => cs.map((c) => ({
        dds: [...c.querySelectorAll('dl.fail-card__facts > dd')].map((d) => d.textContent.replace(/\s+/g, ' ').trim()),
        lists: [...c.querySelectorAll('dl.fail-card__facts > dd')].map((d) => [...d.querySelectorAll('li.swatch')].map((li) => ({ hex: li.querySelector('.swatch__hex').textContent, label: li.getAttribute('aria-label'), vis: li.textContent.replace(/\s+/g, ' ').trim() }))),
      })));
      RESULTS.failures.forEach((f, i) => {
        const img = RESULTS.images.find((x) => x.id === f.imageId);
        const d = cardsData[i];
        if (f.kind === 'palette') {
          expect(d.lists[0].map((x) => x.label), 'right answer').toEqual(img.trueColors.map((c) => `${c.hex}, ${c.name}, ${pc(c.share)} percent`));
          expect(d.lists[1].map((x) => x.label), 'app said').toEqual(img.appColors.map((c) => `${c.hex}, ${pc(c.share)} percent`));
          expect(d.lists[1].map((x) => x.hex)).toEqual(img.appColors.map((c) => c.hex));
          d.lists[1].forEach((x) => expect(x.vis).not.toMatch(/Share/));
          d.lists[0].forEach((x, j) => expect(x.vis).toContain(`${pc(img.trueColors[j].share)}%`));
        } else {
          const runs = img.target.appAreasRuns, lo = Math.min(...runs), hi = Math.max(...runs);
          const pl = (n) => (n === 1 ? '1 patch' : `${n} patches`);
          expect(d.dds[0]).toBe(`${img.target.name}: ${pl(img.target.truePatches)}`);
          expect(d.dds[1]).toBe(`${img.target.name}: ${lo === hi ? pl(lo) : `${lo} to ${pl(hi)} (it varied between runs)`}`);
        }
      });
      const rgbOf = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
      const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
      const lum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
      const parse = (c) => c.match(/\d+/g).slice(0, 3).map(Number);
      for (const x of sw) {
        expect(x.bg, `swatch ${x.hex}`).toBe(`rgb(${rgbOf(x.hex).join(', ')})`);
        const [hi, lo] = [lum(parse(x.bg)), lum(parse(x.fg))].sort((a, b) => b - a);
        expect((hi + 0.05) / (lo + 0.05), `contrast of ${x.hex} label`).toBeGreaterThanOrEqual(4.5);
      }
    });

    test('(10d) no horizontal scroll and no element past the right edge at 320 and 375 px; table rows stack with visible labels', async ({ page }) => {
      for (const w of [375, 320]) {
        await page.setViewportSize({ width: w, height: 640 });
        await page.goto(path);
        const m = await page.evaluate(() => ({
          sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth,
          over: [...document.querySelectorAll('main *')].filter((e) => e.getBoundingClientRect().right > document.documentElement.clientWidth + 0.5 && e.getClientRects().length).map((e) => e.tagName + '.' + e.className).slice(0, 5),
        }));
        expect(m.sw, `${w}px: scrollWidth ${m.sw} > clientWidth ${m.cw}`).toBeLessThanOrEqual(m.cw);
        expect(m.over, `${w}px: elements past the right edge`).toEqual([]);
      }
      const td = page.locator('#results-table tbody tr').first().locator('td').nth(1);
      expect(await td.evaluate((el) => getComputedStyle(el, '::before').content)).toContain('Colors found');
    });

    test('(10e) every eval image loads; results.json link works', async ({ page, request }) => {
      await page.goto(path);
      await page.locator('#source').scrollIntoViewIfNeeded();
      // images are loading="lazy": scroll through so every one is requested
      await page.evaluate(async () => {
        for (const img of document.querySelectorAll('#how-well ~ * img, #how-well ~ * * img')) { img.loading = 'eager'; }
        await Promise.all([...document.images].map((i) => i.complete ? 0 : new Promise((r) => { i.onload = i.onerror = r; })));
      });
      const bad = await page.$$eval('main img', (imgs) => imgs.filter((i) => !(i.complete && i.naturalWidth > 0)).map((i) => i.getAttribute('src')));
      expect(bad, 'images that failed to load').toEqual([]);
      const count = await page.locator('main img').count();
      expect(count).toBe(RESULTS.images.length + 2 * 2);   // thumbs + (image + overlay) per card
      const link = page.locator('#source a[href="/eval/results.json"]');
      await expect(link).toHaveAccessibleName('results.json (raw data file)');
      const res = await request.get('/eval/results.json');
      expect(res.status()).toBe(200);
      expect((await res.json()).summary.imageCount).toBe(RESULTS.summary.imageCount);
      await expect(page.locator('#source a[rel="noopener"]')).toHaveCount(1);
      const css = await request.get('/css/eval-colors.css');
      expect(css.status()).toBe(200);
    });

    test('(10g) jump links and the score cross-link resolve to ids on the page', async ({ page }) => {
      await page.goto(path);
      const jump = await page.$$eval('p.jump a', (as) => as.map((a) => [a.getAttribute('href'), a.textContent, !!document.getElementById(a.getAttribute('href').slice(1))]));
      expect(jump).toEqual([['#techniques', 'The three techniques', true], ['#score', 'The score', true], ['#wrong', 'Two images it gets wrong', true]]);
      await expect(page.locator('#score ~ p a[href="#wrong"]').first()).toHaveText('Where it gets it wrong');
      expect(await page.locator('p.jump').evaluate((p) => p.previousElementSibling.classList.contains('page__lede'))).toBe(true);
    });

    test('(10f) section has no first-person words and cards use the existing swatch classes', async ({ page }) => {
      await page.goto(path);
      const text = norm(await page.evaluate(() => {
        const out = []; for (let e = document.getElementById('how-well'); e && e.id !== 'opencv'; e = e.nextElementSibling) out.push(e.textContent);
        return out.join(' ');
      }));
      expect(text.match(/\b(we|our)\b/gi) || []).toEqual([]);
      await expect(page.locator('article.fail-card li.swatch[data-text].swatch')).toHaveCount(await page.locator('article.fail-card li.swatch').count());
    });
  });
}

# Reaching inside the page: `evaluate`, `BrowserContext`, CDP sessions

**Sources**
- *Evaluating JavaScript*: https://playwright.dev/docs/evaluating
- `BrowserContext` API: https://playwright.dev/docs/api/class-browsercontext
- `CDPSession` API: https://playwright.dev/docs/api/class-cdpsession
- Chrome DevTools Protocol, `Storage` domain: https://chromedevtools.github.io/devtools-protocol/tot/Storage/

## What the docs say
- `page.evaluate(fn, arg)` runs `fn` in the page. The argument "can be a mix of Serializable values and JSHandle instances". Return values must be
  serializable (typed arrays → `Array.from`).
- `browser.newContext()` gives an isolated profile. `context.grantPermissions(['camera'], { origin })` and `clearPermissions()` control permission
  prompts. Two pages in **one** context share IndexedDB (multi-tab tests).
- CDP: `const client = await page.context().newCDPSession(page); await client.send('Domain.method', params)`. Chromium only.
- `Storage.overrideQuotaForOrigin({ origin, quotaSize })` (experimental CDP) overrides the origin's quota, which is the automated version of
  DevTools' "Simulate custom storage quota".

## Rules for this project
- Multi-tab DB upgrade tests: two pages in the same context (see `knowledge/indexeddb-expert/examples/02`).
- Quota tests: CDP `overrideQuotaForOrigin` to a small size, then save until `QuotaExceededError` and assert the "Storage is full" state.
- Verified by running: `examples/03-quota-cdp`. The override is enforced on writes (`QuotaExceededError`), but `estimate()` did **not** reflect
  it in our Chromium, so assert on the failed save, not on `estimate()`.

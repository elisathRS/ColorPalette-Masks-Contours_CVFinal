# Example 01: a Playwright Test suite for the app (real test runner)

What good looks like:
- `playwright.config.cjs`: `webServer` starts a static server over http, `fullyParallel`, `forbidOnly` and `retries` on CI, `trace: 'off'`.
- Tests use **roles and accessible names** (`getByRole('status')`, `getByRole('listitem', { name: '#E76F51, 60 percent' })`) and
  **auto-retrying assertions** instead of sleeps. Accessible-name matching is case-insensitive and substring by default: `name: 'Palette'` also
  matched "Saved palettes" on the first run, so pass `exact: true` for short names.
- Persistence across `page.reload()`; isolation (each test gets a fresh profile, so the library is empty); a **protocol parity** test that loads
  both `protocol.js` files and compares their constants.
- The `app/` folder is a tiny stand-in (a worker plus IndexedDB) so the suite runs in seconds. Point `webServer` at `public/` for the real app.

In the repo: `npx playwright test --trace off`. Here: `node verify.mjs` (uses the pinned runner in `knowledge/_verify`).
Sources: playwright.dev *Writing tests*, *Assertions*, *Test configuration*, *Web server*, *Parallelism*.

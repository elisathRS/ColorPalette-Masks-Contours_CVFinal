# Playwright Test: structure, isolation, assertions, config

**Sources**
- *Installation / Getting started*: https://playwright.dev/docs/intro
- *Writing tests*: https://playwright.dev/docs/writing-tests
- *Assertions*: https://playwright.dev/docs/test-assertions
- *Test configuration*: https://playwright.dev/docs/test-configuration
- *Parallelism*: https://playwright.dev/docs/test-parallel
- *Web server*: https://playwright.dev/docs/test-webserver

## What the docs say
- Tests: `import { test, expect } from '@playwright/test'; test('name', async ({ page }) => { … })`.
- Isolation: "Pages are isolated between tests due to the Browser Context, which is equivalent to a **brand new browser profile**. Every test gets a
  fresh environment" → each test starts with an **empty IndexedDB**.
- Assertions: "By default, the timeout for assertions is set to 5 seconds." Auto-retrying assertions ("will retry until the assertion passes, or the
  assertion timeout is reached … you must `await` them"): `toBeVisible`, `toHaveText`, `toHaveCount`, `toHaveAttribute`… "using non-retrying
  assertions can lead to a flaky test. Prefer auto-retrying assertions whenever possible." Use `expect.poll` / `expect.toPass` for custom retries.
- Config (`playwright.config`): `testDir`, `fullyParallel`, `forbidOnly: !!process.env.CI`, `retries`, `workers`, `use: { baseURL, trace }`, `projects`.
- Parallelism: "runs several worker processes that run at the same time. By default, test files are run in parallel. Tests in a single file are run in
  order, in the same worker process."
- `webServer: { command, url, reuseExistingServer: !process.env.CI }` starts the static server before the tests and waits for `url`.

## Rules for this project
- Run with `npx playwright test --trace off` (CLAUDE.md). Turn traces on only to debug one failing test.
- `webServer` serves `public/` (http, never `file://`: workers and IndexedDB need it).
- Wait on **UI state** (`await expect(page.getByRole('status')).toHaveText('Palette ready')`), never with `waitForTimeout`.
- The app exposes nothing test-only in production. If a hook is unavoidable, gate it behind `?test=1`.
- Verified by running: `examples/01-playwright-suite` (config + 4 tests, run with the real test runner).

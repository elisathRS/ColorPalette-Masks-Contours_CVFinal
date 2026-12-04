# Example 02: two tabs: `versionchange`, `blocked`, and why `db.close()` matters (Chromium)

Two pages in one browser profile simulate an old tab (v1 code) and a newly deployed tab (v2 code).
- **Polite old tab** (`onversionchange → db.close()` + "Reload" banner): the v2 upgrade runs immediately and nobody is blocked.
- **Old tab that ignores `versionchange`:** the new tab's open fires **`blocked`** and stays pending until the old tab is closed. Without a timeout
  that is an infinite spinner. With our `onblocked` banner the user knows to close other tabs.
- Migrations are a list (`MIGRATIONS[v]` upgrades v→v+1), run only up to `e.newVersion`. A first draft used a plain fall-through `switch`
  shared by both tabs: the v1 open also ran the v2 step, and the real 1→2 upgrade then aborted with `ConstraintError`. Bounded loops avoid that.

Run: `node verify.mjs`. Sources: MDN `blocked` event, `versionchange` event, *Using IndexedDB* (version changes while open in another tab).

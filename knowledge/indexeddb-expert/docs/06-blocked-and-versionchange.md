# Multi-tab safety: `blocked`, `versionchange`, `VersionError`

**Sources**
- MDN `IDBOpenDBRequest: blocked event`: https://developer.mozilla.org/en-US/docs/Web/API/IDBOpenDBRequest/blocked_event
- MDN `IDBDatabase: versionchange event`: https://developer.mozilla.org/en-US/docs/Web/API/IDBDatabase/versionchange_event
- MDN *Using IndexedDB* (Version changes while a web app is open in another tab): https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Using_IndexedDB

## What MDN says
- `blocked`: "executed when an open connection to a database is **blocking a versionchange transaction** on the same database."
- `versionchange`: "fired when a database structure change (`upgradeneeded` event sent on an `IDBOpenDBRequest` or `IDBFactory.deleteDatabase`)
  was requested elsewhere (most probably in another window/tab on the same computer)."
- The recommended handler: "`db.onversionchange = (event) => { db.close(); console.log('A new version of this page is ready. Please reload or close
  this tab!'); };` … If you don't do this then the upgrade won't happen until the user closes the tab."
- "You should also listen for `VersionError` errors to handle the situation where already opened apps may initiate code leading to a new attempt to
  open the database using an outdated version."
- `deleteDatabase()` is blocked the same way by open connections.

## Rules for this project
- Old tab: `onversionchange` → `db.close()` + banner "This app was updated in another tab. Reload to keep working." (disable save until reload).
- New tab: `onblocked` → banner "Close other tabs of this app to finish updating." and keep the open promise pending (with the 10 s timeout →
  Repair screen).
- `VersionError` (this tab's code is older than the DB) → "Reload to get the latest version".
- Verified by running: `examples/02-two-tabs-blocked-versionchange` (two pages in one Chromium context; v1 page closes on `versionchange`, v2
  upgrade completes; without the handler the v2 open stays blocked).

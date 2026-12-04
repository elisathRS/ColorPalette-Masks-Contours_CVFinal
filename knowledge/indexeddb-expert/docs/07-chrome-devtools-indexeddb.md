# Chrome DevTools: view, refresh and delete IndexedDB data

**Source**
- Chrome DevTools *View and change IndexedDB data*: https://developer.chrome.com/docs/devtools/storage/indexeddb
- Chrome DevTools *Application panel* / *Clear site data*: https://developer.chrome.com/docs/devtools/storage/application

## What the page says
- **View:** Application tab → expand **IndexedDB** → databases listed as `name - origin`; object stores under them, indexes under stores.
  "Click a database to see its origin and version number." Click a store to see key-value pairs; **Total entries** and **Key generator value**
  ("the next available key", only with key generators) are shown. Click an index to sort by it.
- **Third-party databases are not visible** (e.g. inside an ad iframe).
- **Refresh:** "IndexedDB values in the Application panel **do not update in real-time**. Click **Refresh** when viewing an object store … or view a
  database and click **Refresh database**."
- **Edit:** keys and values are **not editable** in the panel; use a **Snippet** (Sources → Snippets) to run JS that edits IndexedDB.
- **Delete:** select a pair and press Delete (or **Delete Selected**); **Clear object store**; view the database and click **Delete database**;
  delete everything: **Clear storage** pane → keep IndexedDB checked → **Clear site data**.

## How we use it
- Debugging a save: open `palette-extractor` → `palettes`, click **Refresh**, check the record (`schema`, `colors[]`, `favorite` as 0/1).
- Debugging a stuck upgrade: the version number shown tells you whether the v→v+1 migration ran; if `blocked`, close other tabs.
- User recovery (Repair screen copy): "Open DevTools → Application → IndexedDB → palette-extractor → Delete database", or Clear site data. Export
  JSON first.
- `Delete database` from DevTools is itself a `versionchange` for open tabs → our `onversionchange` handler closes the connection.

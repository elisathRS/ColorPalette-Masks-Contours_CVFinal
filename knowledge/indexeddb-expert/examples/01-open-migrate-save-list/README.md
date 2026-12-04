# Example 01: open + migrate, save in one transaction, list, Blob thumbnails (Chromium)

What good looks like (`palette-db.js`):
- `openDB()`: fall-through `switch (oldVersion)` migration, `onblocked`, `onversionchange → db.close()`, a timeout, and `onerror` (VersionError).
- `savePalette()`: the thumbnail Blob is made **before** the transaction. One `readwrite` transaction (`durability: 'strict'`) writes the palette,
  the thumbnail and a history event, and resolves on **`complete`**.
- `listPalettes()`: newest first via `index('createdAt').openCursor(null, 'prev')`, with a page limit.
- Indexes: `tags` is `multiEntry`. **`favorite` is stored as `0|1`**: this example proves `true/false` records are never indexed, because
  booleans are not valid IndexedDB keys.
- Data survives a page reload. Opening with a lower version than stored fails with `VersionError`.

Run: `node verify.mjs`. Sources: MDN *Using IndexedDB*, `createIndex()`, `openCursor()`, `transaction()`, `Blob`, *Basic terminology*.

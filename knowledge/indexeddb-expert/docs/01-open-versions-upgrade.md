# Opening a database, versions and `onupgradeneeded`

**Sources**
- MDN *Using IndexedDB*: https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Using_IndexedDB
- MDN *IndexedDB key characteristics and basic terminology*: https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Basic_Terminology
- MDN `IDBFactory.open()`: https://developer.mozilla.org/en-US/docs/Web/API/IDBFactory/open
- MDN `IDBFactory.deleteDatabase()`: https://developer.mozilla.org/en-US/docs/Web/API/IDBFactory/deleteDatabase

## What MDN says
- `indexedDB.open(name, version)` returns an `IDBOpenDBRequest`. "If the database doesn't already exist, it is created by the open operation,
  then an `onupgradeneeded` event is triggered and you create the database schema in the handler for this event. If the database does exist but
  you are specifying an upgraded version number, an `onupgradeneeded` event is triggered straight away".
- "The version of the database determines the database schema — the object stores in the database and their structure."
- "Version numbers are integers … values of 2.1 and 2.4 are both rounded to 2. Attempting to upgrade between numbers that round to the same
  integer will not fire an `onupgradeneeded` event."
- `onupgradeneeded` runs inside a special **`versionchange` transaction**: "In the handler for the upgradeneeded event, you should create the object
  stores needed for this version". `createObjectStore` / `createIndex` throw `InvalidStateError` anywhere else.
- `event.oldVersion` is `0` for a brand-new database; `event.newVersion` is the requested version. The `success` event fires only after the
  upgrade transaction completes.
- Opening with a **lower** version than the stored one fails with a **`VersionError`** ("You should also listen for VersionError errors").
- Add `success` and `error` handlers to every request; errors bubble from request → transaction → database.

## The pattern we use (fall-through migrations)
```js
const DB_NAME = 'palette-extractor', DB_VERSION = 1;
export function openDB({ timeoutMs = 10000, onBlocked, onVersionChange } = {}) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    const t = setTimeout(() => reject(Object.assign(new Error('Database did not open in time'), { code: 'DB_TIMEOUT' })), timeoutMs);
    req.onupgradeneeded = (e) => {
      const db = req.result, tx = req.transaction;           // the versionchange transaction
      switch (e.oldVersion) {                                // NO break: each case falls through to the next
        case 0: {
          const p = db.createObjectStore('palettes', { keyPath: 'id' });
          p.createIndex('createdAt', 'createdAt'); p.createIndex('favorite', 'favorite');
          p.createIndex('tags', 'tags', { multiEntry: true });
          db.createObjectStore('thumbnails', { keyPath: 'paletteId' });
          db.createObjectStore('settings', { keyPath: 'key' });
          db.createObjectStore('history', { autoIncrement: true }).createIndex('at', 'at');
        }
        // case 1: (future v2) tx.objectStore('palettes').createIndex(...)
      }
    };
    req.onblocked = () => onBlocked?.();                    // another tab holds an old version open
    req.onsuccess = () => { clearTimeout(t); const db = req.result;
      db.onversionchange = () => { db.close(); onVersionChange?.(); };   // let the other tab upgrade
      resolve(db); };
    req.onerror = () => { clearTimeout(t); reject(req.error); };       // VersionError, QuotaExceededError, …
  });
}
```
Rules: never edit an old `case`; only append. Bump `DB_VERSION` **together with** the new case. Verified by running: `examples/01-open-migrate-save-list`.

**Caveat (found by running `examples/02`):** a fall-through `switch` applies *every* later case. That's correct only while the code has no case
at or above its own `DB_VERSION`. If a case for v→v+1 lands before `DB_VERSION` is bumped (or test code opens older versions), a fresh
install runs the future step too, and the real upgrade later fails (`ConstraintError` → `AbortError`). The bounded form avoids this:
```js
const MIGRATIONS = [ (db) => { /* 0→1: create stores */ }, (db, tx) => { /* 1→2 */ } ];
for (let v = e.oldVersion; v < e.newVersion; v++) MIGRATIONS[v](db, req.transaction);
```

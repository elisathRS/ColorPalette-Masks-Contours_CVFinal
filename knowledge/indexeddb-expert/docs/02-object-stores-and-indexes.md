# Object stores, keys and indexes

**Sources**
- MDN *Using IndexedDB* (Structuring the database): https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Using_IndexedDB
- MDN `IDBObjectStore.createIndex()`: https://developer.mozilla.org/en-US/docs/Web/API/IDBObjectStore/createIndex
- MDN `IDBObjectStore.put()`: https://developer.mozilla.org/en-US/docs/Web/API/IDBObjectStore/put
- MDN `IDBObjectStore.getAll()`: https://developer.mozilla.org/en-US/docs/Web/API/IDBObjectStore/getAll
- MDN `IDBIndex.openCursor()`: https://developer.mozilla.org/en-US/docs/Web/API/IDBIndex/openCursor
- MDN *Basic terminology* (key, key path, valid keys): https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Basic_Terminology

## What MDN says
- Key options: **key path** (in-line key read from the value, e.g. `{ keyPath: 'id' }`), **key generator** (`{ autoIncrement: true }`), both, or
  neither (out-of-line key passed to `add/put`).
- `createIndex(name, keyPath, { unique, multiEntry })`: "`multiEntry` — If true, the index will add an entry in the index **for each array element**
  when the keyPath resolves to an array. If false, it will add one single entry containing the array." Throws `ConstraintError` if the index
  exists, `InvalidStateError` outside a `versionchange` transaction.
- `put()` inserts or replaces; `add()` fails with `ConstraintError` if the key exists. Values must be structured-cloneable (`DataCloneError`
  otherwise: functions, DOM nodes, class instances lose their prototype).
- `getAll(query?, count?)` returns all matching values. `index.openCursor(range, direction)` iterates in index order; `'prev'` = newest first on
  a `createdAt` index.
- Valid keys are numbers, strings, `Date`s, binary and arrays of valid keys. **Booleans, `null`, `undefined` and objects are not valid keys.**
  A record whose index key path doesn't resolve to a valid key is simply **not added to that index** (no error).

## Consequence for our schema (verified)
- `palettes.favorite` holding `true/false` is **never indexed**: `index('favorite').count()` returns 0. Store `favorite` as **`0 | 1`**
  (or omit the field when not a favorite) so `index('favorite').getAll(1)` works. Shown by `examples/01-open-migrate-save-list`.
- `tags` with `multiEntry: true`: `index('tags').getAll('warm')` finds every palette tagged `warm`.
- Listing the library: `index('createdAt').openCursor(null, 'prev')`, newest first, stop after a page (e.g. 50).

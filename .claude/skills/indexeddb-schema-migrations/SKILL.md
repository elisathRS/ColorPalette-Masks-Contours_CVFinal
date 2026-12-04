---
name: indexeddb-schema-migrations
description: "IndexedDB schema for the palette library (database palette-extractor, stores palettes/thumbnails/settings/history, indexes), onupgradeneeded with fall-through migrations, record schema field, VersionError. Use when changing js/storage/db.js, the palette record shape, or DB_VERSION."
---

# IndexedDB schema, versions & migrations (skill S8)

Source of truth: `docs/03-indexeddb-storage.md` §2–§3.

## Schema v1 (`palette-extractor`)
| Store | Key | Indexes |
|---|---|---|
| `palettes` | keyPath `id` (`crypto.randomUUID()`) | `createdAt`, `favorite`, `tags` (`multiEntry: true`) |
| `thumbnails` | keyPath `paletteId` | – (value `{ paletteId, blob }`) |
| `settings` | keyPath `key` | – (value `{ key, value }`) |
| `history` | `autoIncrement` (out-of-line) | `at` |

Palette record: `{ id, schema:1, name, createdAt, updatedAt, source:{kind:'upload'|'webcam',fileName,width,height},
params:{k,colorSpace,maxSide,attempts,opencv:'4.13.0'}, colors:[{rgb,hex,share}], compactness, favorite, tags }`.
**`favorite` is `0 | 1`**, never `true/false`: booleans are not valid IndexedDB keys, so they never appear in the `favorite` index (verified).
A fall-through `switch` runs every later case: add `case N` only together with bumping `DB_VERSION` to N+1, or loop `for (v = oldVersion; v < newVersion; v++)`.

## Rules
- Structure changes happen **only** in `onupgradeneeded`. Use a fall-through `switch (event.oldVersion)` with one `case` per version.
  **Never edit an old case.** Add `case N:` and bump `DB_VERSION`.
- Versions are integers (2.4 rounds to 2).
- Migrate records with a cursor on `req.transaction.objectStore(...)` inside the upgrade.
- Handle `req.onerror` with `VersionError`: an older app copy is opening a newer DB, so ask the user to reload.
- Store only structured-cloneable plain data and Blobs. Never store `cv.Mat`s, heap views or class instances.
- Every schema change updates `docs/03-indexeddb-storage.md` §2 and `docs/00-architecture.md` §4.3 in the same change.

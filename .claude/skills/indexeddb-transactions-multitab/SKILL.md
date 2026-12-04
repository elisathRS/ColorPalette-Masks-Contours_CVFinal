---
name: indexeddb-transactions-multitab
description: "Correct IndexedDB transactions and multi-tab safety: one readwrite transaction for palette+thumbnail+history, transaction auto-commit and TransactionInactiveError, blocked and versionchange events with db.close(). Use when writing repos in js/storage/, or debugging saves that fail or DB opens that hang."
---

# IndexedDB transactions & multi-tab safety (skill S9)

Source: `docs/03-indexeddb-storage.md` §1, §3, §4. MDN *Using IndexedDB*.

## Transactions
- Modes are `readonly` (default) and `readwrite`, scoped to the stores you need. Only one readwrite transaction per store runs at a time.
- **Auto-commit:** a transaction goes inactive when control returns to the event loop with no pending request.
  **Never** `await` non-IDB work (worker results, `fetch`, `toBlob`, timers) inside a transaction. Prepare all data first.
- Save is **one** transaction over `['palettes','thumbnails','history']`: `put` palette, `put` thumbnail, `add` history.
  Wrap it in a promise that resolves on `oncomplete` and rejects on `onabort`/`onerror` with `t.error`.
- Use `put` for upserts. Use `add` when a duplicate should fail (`ConstraintError`).
- List newest first: `index('createdAt').openCursor(null, 'prev')` and stop at `limit`.

## Multi-tab
- Open **one** connection per page at startup and reuse it.
- `db.onversionchange = () => { db.close(); /* show "new version ready – reload" */ }`. Without this the upgrade waits until the old tab closes.
- `req.onblocked` shows "Close other tabs of this app to finish updating". Never spin forever.
- `indexedDB.deleteDatabase()` (Reset library) can also be blocked. Close your own connection first and handle `onblocked`.

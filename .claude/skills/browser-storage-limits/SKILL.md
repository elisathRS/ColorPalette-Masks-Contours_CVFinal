---
name: browser-storage-limits
description: "Browser storage quotas and data safety for the palette library: navigator.storage.estimate()/persist(), Chrome 60% per-origin quota, eviction, Incognito, QuotaExceededError handling, JSON export/import. Use when handling save errors, designing storage UI copy, or implementing export/import and the storage info panel."
---

# Browser storage limits & data safety (skill S10)

Source: `docs/03-indexeddb-storage.md` §5. MDN *Storage quotas and eviction criteria*.

## Facts
- Quota is per origin. Chrome allows up to **60% of total disk** (best-effort and persistent). Firefox best-effort is min(10% of disk, 10 GiB).
- Data is **best-effort** by default and evicted LRU under storage pressure. Persistent origins are skipped.
- `navigator.storage.persist()` works on the page only (not in workers) and needs HTTPS. Chrome grants it silently based on engagement.
- `navigator.storage.estimate()` returns approximate `{ usage, quota }`.
- Incognito uses different quotas and its data is deleted when the session ends.
- Each Netlify deploy-preview URL is a separate origin with a separate library.

## Rules
- Call `persist()` once at startup (page) and store the result in settings.
- On save failure with `QuotaExceededError` (transaction abort), show "Storage full – delete old palettes or export your library" with the estimate numbers.
- Budget: palette record < 2 KB, thumbnail about 20–60 KB, **no original photos**.
- Offer **Export library (JSON)** without thumbnails, and **Import** (validate the `schema` field, upsert by `id`).
- UX copy must warn that Clear site data and Incognito lose the library (coordinate with `apple-hig-interaction`).

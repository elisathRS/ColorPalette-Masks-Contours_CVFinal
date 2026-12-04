# Example 03: simulate a full disk with CDP and check the storage-full path (Chromium)

What good looks like:
- `context.newCDPSession(page)` + `Storage.overrideQuotaForOrigin({ origin, quotaSize })`, the automated version of DevTools' Application → Storage
  "simulate a custom storage quota".
- Saving ~256 KB thumbnails until the 2 MB quota is hit makes the transaction **abort with `QuotaExceededError`** (7th save), and the app shows
  "Storage is full…" instead of hanging. Calling without `quotaSize` removes the override, and saving works again.
- Found by running: the override is **enforced on writes, but `navigator.storage.estimate()` keeps reporting the normal quota** (10 GiB here). So
  quota tests must assert the write failure and the UI state, not `estimate()`.

Run: `node verify.mjs`. Sources: Playwright `CDPSession`, CDP `Storage` domain, MDN *Storage quotas and eviction criteria*, Chrome DevTools
*Application panel*.

# Storage quotas, eviction, `estimate()` and `persist()`

**Sources**
- MDN *Storage quotas and eviction criteria*: https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria
- MDN `StorageManager.estimate()`: https://developer.mozilla.org/en-US/docs/Web/API/StorageManager/estimate
- MDN `StorageManager.persist()`: https://developer.mozilla.org/en-US/docs/Web/API/StorageManager/persist

## What MDN says
- "Data for an origin can be stored in two ways in a browser, **persistent** and **best-effort**." Best-effort data can be evicted under storage
  pressure (least-recently-used origins first); persistent data is only removed by the user.
- Chromium: "an origin can store up to **60% of the total disk size** in both persistent and best-effort modes." WebKit (macOS 14 / iOS 17+):
  around 60% for browser apps, around 15% for other apps that embed web content. Firefox: smaller of 10% of disk or 10 GiB per group (best-effort).
- "in private browsing mode (also called Incognito in Chrome …), browsers may apply different quotas, and **stored data is usually deleted when the
  private browsing mode ends**."
- `navigator.storage.estimate()` resolves to `{ usage, quota }` (bytes, approximations). Available in workers.
- `navigator.storage.persist()` "returns a Promise that resolves to `true` if permission is granted and bucket mode is persistent, and `false`
  otherwise. The browser may or may not honor the request". Secure context only; **not available in workers**.
- Exceeding the quota makes writes fail with **`QuotaExceededError`** (the transaction aborts).

## Rules for this project
- Ask for `persist()` after the user saves their first palette (never on first load). Remember `persistAsked` in `settings`.
- Show usage from `estimate()` in Settings. On `QuotaExceededError`: say "Storage is full", offer **Export JSON** and deleting old palettes.
  Never lose the palette on screen.
- Verified by running: `qa-test-engineer/examples/03-quota-cdp` sets a tiny quota with CDP and checks the error path.

---
name: devtools-diagnostics
description: "Diagnosing and recovering the app with Chrome DevTools: Application panel → IndexedDB (view, refresh, delete entry/store/database), Application → Storage (usage chart, Clear site data, simulate custom quota), Memory heap snapshots, Performance recording, Task Manager, worker console context. Use when debugging hangs, storage or memory problems, or writing user-facing recovery help."
---

# Chrome DevTools diagnostics & recovery (skill S17)

Source of truth: `docs/05-troubleshooting-hangs-devtools.md`.

## Open the Application panel
DevTools → Command menu (Ctrl+Shift+P / Cmd+Shift+P) → type `application` → **Show Application**.

## IndexedDB
- Application → **IndexedDB** → `palette-extractor - <origin>`. Click it to see the **version**.
- Click a store to see entries (Total entries, Key generator value). Click an index to sort.
- Data is **not live**. Click **Refresh** (store) or **Refresh database**.
- Delete: select a row → **Delete Selected**. **Clear object store**. **Delete database**.
- Values can't be edited in the panel. Use the Console or a Snippet.

## Storage
Application → **Storage**: usage pie chart, **Clear site data** (check IndexedDB and Cache storage), and **Simulate custom storage quota**.
**Clear site data deletes the user's library permanently.** Export first.

## Hangs and memory
- Task Manager (Shift+Esc): memory per tab. End a frozen process from there.
- Performance panel with Memory checked: a rising baseline means a leak.
- Memory panel → Heap snapshot → **Comparison**: Wasm heap growth shows as a large `ArrayBuffer`.
- Console context drop-down → select the worker → run `cv.getBuildInformation()` and check `cv.HEAP8.length`.

## Symptom → first check
| Symptom | Check |
|---|---|
| "Loading engine" forever | Network: opencv.js status and content-type, or 404/HTML (catch-all rewrite) |
| Library stuck loading | DB version in Application → IndexedDB. Close other tabs (blocked upgrade) |
| Slower each run, then crash | Memory comparison. Un-deleted `cv.Mat`s |
| Save fails | Console `QuotaExceededError` / `TransactionInactiveError` |

# Diagnosing failures with Chrome DevTools (for test triage and user help)

**Sources**
- *View and change IndexedDB data*: https://developer.chrome.com/docs/devtools/storage/indexeddb
- *Application panel*: https://developer.chrome.com/docs/devtools/application
- *Fix memory problems*: https://developer.chrome.com/docs/devtools/memory-problems
- Project: `docs/05-troubleshooting-hangs-devtools.md`

## Checklist (symptom → where to look)
| Symptom | DevTools |
|---|---|
| Spinner never ends after "Extract" | Console: switch the JavaScript context selector to the **worker** and look for `cv-error` or exceptions (standard DevTools UI, not covered by the pages above) |
| Save hangs / DB never opens | Application → IndexedDB → `palette-extractor` (version number); other tabs open? (`blocked`). Values don't live-update: click **Refresh** |
| Saved palettes missing after reload | Incognito? Application → Storage usage; "Clear site data" was used? |
| Gets slower each run | Task Manager *JavaScript memory*; Memory → heap snapshots → **Comparison**; worker heap via `info` message |
| `QuotaExceededError` | Application → Storage: "You can also clear site data and **simulate a custom storage quota**" (Application panel page) to reproduce |

Always attach to a bug: console output from both contexts (page and worker), the DB version, and the trace of the failing test (`--trace on` for that test only).

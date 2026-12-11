# UX spec: Color Palette Extractor

Owner: Wren (UX). Readers: Loom builds from this file, Sable styles it, Vera tests it (ids, copy and a11y rules below are the test targets).
Sources: `docs/00-architecture.md` §4, §5.5, §7 · `docs/05-troubleshooting-hangs-devtools.md` §2, §3 · `knowledge/ux-designer-apple-hig/` (HIG notes and
`examples/01-state-inventory/states.json`, `examples/02-delete-with-undo`). Frozen interfaces (protocol, DB schema, token names, color object) are not
changed here.
**Classes:** this spec names elements by id and `data-` attribute only. CSS class names (`.library-tile`, `.swatch__chip`, `.swatch__copy-rgb` and so on) belong to
Sable: use the id→class crosswalk in `docs/ui-spec.md`.

Design stance: picture the worst moment first (camera denied, disk full, a slow phone, a second tab open), then design the happy path on top of it.
One primary action per screen. Defaults that work (k = 6, Lab, 200 px, 3 attempts). Advanced options live in the Settings sheet.

## 1. The primary flow

Three taps for the common case: **Choose photo** → pick a file → **Save to library**. There is no separate "Extract" step. Choosing a photo starts
extraction with the saved defaults, and the name field is pre-filled so Save works with one tap.

```
 #view-start ──Choose photo / drop a photo──▶ (reading photo) ─▶ (finding colors) ─▶ #view-result [unsaved]
     │                                                                                   │  │
     └──Use camera──▶ #view-camera ──Take photo──▶ (reading photo) ─▶ …                  │  ├─ Update palette (other k, same photo, optional)
                                                                                         │  ├─ Copy HEX / RGB / all
                                                                                         │  └─ Save to library (primary, explicit)
                                                                                         ▼
                                                                    #view-library ◀── toast "Saved to library"  [View]
                                                                       │  grid of tiles: open · favorite · rename · delete (Undo)
                                                                       └─ Export · Import   (and #sheet-repair → Export / Reset app data; #sheet-settings → Reset app data)
 Leaving a SAVED result (rule 3a) clears it: the Extract tab afterwards shows #view-start, never the old result.
```

Rules:
1. **Explicit save, not auto-save** (00 §4.2). Extraction never writes to the library. The `history` store logs `extract` events as the schema defines; that is
   not user-visible.
2. If the engine is still loading when a photo is chosen, the photo appears at once, the status reads "Preparing color engine…", and extraction starts by
   itself when the engine is ready (same 30 s limit). Browsing the library never waits for the engine.
3. Leaving an unsaved result (Library tab, "Choose another photo", closing the tab) never shows a confirmation alert. The unsaved palette is cheap to
   recreate. Instead, the result view keeps Save visible, and the tab bar shows nothing special. (HIG: no alerts for common, recoverable actions.)
3a. **A saved result does not linger (Extract starts fresh).** Right after Save succeeds, the result stays on screen so the person sees the confirmation
   (button "Saved", toast "Saved to library" with View). Once a result has been saved, leaving the Extract view clears it: the Library tab, the toast's
   View, and opening any palette all release the photo and the palette. When the person comes back, the Extract tab shows `#view-start` (Choose photo / Use
   camera), not the old result. Pressing the Extract tab while already on the saved result is not leaving, so nothing is cleared. The saved palette is still in
   the library. This rule applies only to a result that has been saved; an unsaved result keeps rule 3 (kept when leaving, no confirmation). Showing
   `#view-start` this way follows the normal `#view-start` focus rules (6.2); no extra announcement.
4. **Update palette** (re-run with a different number of colors) reuses the prepared photo that is still in memory. It is a secondary button next to a
   "Colors" stepper (2 to 12). It changes the number for this photo only and does not change the Settings default.
5. Default palette name: the file name without its extension (max 60 characters), or "Camera photo, 4 Dec 2026" for the camera, or "Nine-patch quilt (sample)" for the sample photo. The user can edit it before
   saving or rename it later.
6. The original photo is never stored. Only the palette record and a small preview (thumbnail) are saved.

## 2. Views, regions and stable ids

Loom must use these ids exactly. Vera targets them. One page (`index.html`) with views toggled by the `hidden` attribute; the hash gives deep links and
the Back button (`#/extract`, `#/library`, `#/palette/<id>`, `#/camera`). No server rewrite is involved.

### 2.1 Navigation model
- **Top toolbar** (`#toolbar`, glass, sticky, `<header>` containing `<nav aria-label="Main">`):
  - Tabs: `#nav-extract` ("Extract") and `#nav-library` ("Library"). They are links/buttons with `aria-current="page"` on the active one. Not an
    ARIA `tablist` (the content is separate views, not panels in one widget). Current item: `#view-start`, `#view-camera` and unsaved `#view-result` →
    Extract. `#view-library` and `#/palette/<id>` (saved mode) → Library.
  - `#btn-settings` ("Settings", opens `#sheet-settings`), `#btn-repair` ("Repair", opens `#sheet-repair`). Both are always reachable, including while
    the engine or the library is broken.
  - Labels: icon + text at 601 px and wider; icon-only below 601 px, with the same accessible name (`aria-label`) and a 44 × 44 px target.
  - The toolbar stays visible in the camera view too (Cancel and Esc are not the only way out).
- **Footer** (`#footer`): privacy line, then the link row `.footer__links` in this order: **How it works** (`how-it-works.html`) · **Resources** (`resources.html`) ·
  **Source code** (the GitHub repository). Then, after the link row and in its own wrapper `.footer__actions`, the button **Reset app data** (`#btn-footer-reset`).
  It shares the row with the links when it fits and drops to its own row when the footer wraps. It is never inside `.footer__links` and has no "·". Spacing from the nearest link:
  at least 24 px in a row, at least 16 px when wrapped. By owner request the footer label has no ellipsis; it still opens the two-step confirmation (3.7).
  The Settings and Repair buttons keep "Reset app data…".
  - Labels are the visible text and the accessible name. No `aria-label` (so the visible label is the name, WCAG 2.5.3). The link is "Source code", not "GitHub" or "Code".
  - **Source code opens in the same tab**: no `target`, `rel="noopener"`. (Decision: it is a normal link, the back button returns to the app, and the library is in
    IndexedDB so nothing is lost. No "opens in a new tab" text needed.)
  - **`#btn-footer-reset` has no `aria-haspopup="dialog"`: decision is NO**, same as `#btn-settings-reset-data` and `#btn-open-reset`. The footer label has no "…" (owner request), so the dialog
    title "Reset app data?" and the Export first / Continue / Cancel step carry the warning. It is a `<button type="button">`, link-styled, text in `--danger`. It never deletes by itself, it only opens `#dialog-reset` step 1.
  - Footer a11y numbers: see 6.1a.
- **Camera** is a full-screen view, not a sheet (HIG: sheets are for simple tasks).
- **Sheets** are `<dialog>`: Settings and Repair. Small confirmations (rename, reset) are `<dialog>` alerts.
- Skip link first in the DOM: `#skip-link` → `#main` ("Skip to content").

### 2.2 Id list

| Id | What | Notes |
|---|---|---|
| `#app` | Root | |
| `#skip-link` | "Skip to content" | First tab stop |
| `#toolbar`, `#nav-extract`, `#nav-library`, `#btn-settings`, `#btn-repair` | Top toolbar | See 2.1 |
| `#banner-region` | Region for persistent banners (`role="region"` with `aria-label="App status"`) | Holds `#banner-engine` and `#banner-db`; each banner has a message, buttons, and is removed when resolved |
| `#banner-engine` | Engine loading / failed / offline / restarting | Inline under the toolbar |
| `#banner-db` | Library blocked / outdated / can't open | |
| `#main` | `<main>` | Contains exactly one visible view |
| `#view-start` | Home: choose photo, camera, drop zone | `h1` `#start-title` |
| `#drop-zone` | The drop target (the whole start card) | Not a tab stop. The buttons inside are |
| `#btn-choose-photo` | Primary button. Opens the file picker | |
| `#file-input` | `<input type="file" accept="image/*">` | Visually hidden, not `display:none`, triggered by the button. Also the target for the "Choose another photo" buttons |
| `#btn-use-camera` | Secondary button | |
| `#camera-purpose` | The line under the camera button | `aria-describedby` of `#btn-use-camera` |
| Sample group (wrapper `.drop-zone__sample`, no id, no ARIA role) | Last block inside `#drop-zone`, after the camera button and `#camera-purpose`. Holds `#btn-sample-photo` and `#sample-purpose` | Class belongs to Sable (crosswalk). Visually quieter than the two buttons above it |
| `#btn-sample-photo` | "Try a sample photo" (plain style, `btn--plain`; never primary) | `<button type="button">`, `aria-describedby="sample-purpose"`. While a sample loads it is `aria-disabled="true"` and stays focusable (like `#btn-save` after saving). Activating it then does nothing and announces nothing |
| `#sample-purpose` | The hint under the button: "No photo at hand? Try a sample quilt photo." | Plain text, visible always, `aria-describedby` target of `#btn-sample-photo` |
| `#start-message` | Inline message area on the start view (unsupported file, camera problems, sample photo loading and failure) | Carries `data-state="sample-loading"` or `data-state="sample-failed"` while it shows those states (3.2). Not a live region (6.3). Buttons inside: `#btn-sample-retry` ("Try again", primary inside the message), `#btn-sample-choose` ("Choose photo") |
| `#btn-sample-retry`, `#btn-sample-choose` | Buttons of `sample-failed` | Exist only while `sample-failed` shows. Retry re-runs the same flow. Choose clears the message and opens the file picker (3.2) |
| `#btn-empty-sample` | "Try a sample photo" (plain style, `btn--plain`) in `#library-empty`, below "Choose photo" and "Use camera" | Goes to `#view-start` and runs the same sample flow (3.2). Never primary |
| `#view-camera` | Full-screen camera | `h1` "Camera" |
| `#camera-preview` | `<video>` (muted, `playsinline`) | |
| `#btn-capture` | "Take photo" (primary) | Always has the visible text label "Take photo", not an icon-only shutter (Sable keeps contrast of the label on the live video) |
| `#btn-camera-cancel` | "Cancel" | Esc does the same |
| `#camera-message` | Permission and device problems, with actions | |
| `#view-result` | Result of an extraction (mode `unsaved`) and a saved palette (mode `saved`, `#/palette/<id>`) | `h1` `#result-title` is the palette name in saved mode and "Your palette" in unsaved mode. `data-mode="unsaved\|saved"` |
| `#result-photo` | The photo (solid, true color, never tinted) | `alt` = "Sample quilt photo" on a result made from the sample photo, otherwise "Your photo" (saved palettes too). In saved mode with no preview: placeholder (see 2.4). Nothing is ever drawn over it, except the temporary "Show in photo" overlay in section 10 |
| `#result-status` | Inline status beside or under the photo and next to the palette ("Reading photo…", "Finding colors…", "6 colors found", errors) | Never over the photo. Plain text, not a live region (the same text goes to `#status`) |
| `#palette-list` | `<ul>` of swatches | `aria-label="Palette, 6 colors"` |
| Swatch (one `<li>` of `#palette-list` each) | Swatch component. See 2.3 | `data-index`, `data-hex`. Classes: see ui-spec crosswalk |
| `#btn-copy-all` | "Copy all" (copies HEX list) | |
| `#field-name`, `#input-name` | Palette name (label "Name") | Unsaved mode only; saved mode uses Rename |
| `#stepper-k`, `#btn-update` | "Colors" stepper (minus, value, plus; 2 to 12) on the result view, and "Update palette" | Not the same control as Settings `#set-k`, which is a range slider with a value label |
| `#btn-save` | "Save to library" (primary, unsaved mode) | Becomes "Saved" (`aria-disabled="true"`, stays focusable) after success. Look: full opacity, a check mark before the label, not dimmed (it must not look disabled or broken). It is a confirmation, not an action |
| `#btn-new-photo` | "Choose another photo" | Becomes the primary button after saving |
| `#btn-result-favorite`, `#btn-result-rename`, `#btn-result-delete` | Saved-mode actions | Same behavior as library tile actions |
| `#view-library` | The library | `h1` `#library-title` |
| `#library-note` | "Your library lives only in this browser on this device…" | Always visible, not dismissible |
| `#library-count` | "12 palettes" | |
| `#filter-favorites` | Toggle "Favorites only" | `aria-pressed` |
| `#library-grid` | `<ul>` of tiles | |
| Library tile (one `<li>` of `#library-grid` each) | Library tile | `data-id`. Buttons: open, favorite (`aria-pressed`), rename, delete. Classes: see ui-spec crosswalk |
| `#library-empty` | Empty library card | Buttons "Choose photo", "Use camera", then the plain "Try a sample photo" (`#btn-empty-sample`) |
| `#library-loading` | "Loading library…" | |
| `#btn-export`, `#btn-import`, `#input-import` | Export and Import (the file input is hidden like `#file-input`, accepts `.json`) | |
| `#toast-region` | Container for one toast | `#toast` inside it; Undo button `#toast-undo`. Not a live region. It is a top-layer popover (`popover="manual"`, shown with `showPopover()`), so it can sit above an open `<dialog>`; but see 3.10: feedback for actions inside a dialog is inline |
| Dialog feedback line (no id) | One inline line inside each of `#sheet-settings`, `#sheet-repair`, `#dialog-reset`, `#dialog-rename` | `data-role="feedback"`, plain text, not a live region (the text also goes to `#status`). See 3.10 |
| `#status` | The one polite live region (`role="status"`, `aria-live="polite"`, `aria-atomic="true"`), visually hidden | Always in the DOM from first paint |
| `#status-urgent` | The one assertive region (`role="alert"`), visually hidden | Rarely used. See 6.3 |
| `#sheet-settings` | `<dialog>` Settings | Controls: `#set-k`, `#set-space`, `#set-size`, `#set-accuracy`, `#btn-settings-done`, `#btn-settings-reset` ("Reset to defaults", plain, no confirmation), and `#btn-settings-reset-data` ("Reset app data…", danger section, opens `#dialog-reset`). See 5 |
| `#btn-settings-reset-data` | "Reset app data…" in `#sheet-settings` | Destructive style, never the default focus. Same dialog and flow as `#btn-open-reset` (3.7) |
| `#sheet-repair` | `<dialog>` Repair | See section 4. Ids: `#repair-engine`, `#btn-restart-engine`, `#repair-library`, `#btn-repair-export`, `#repair-storage`, `#btn-open-reset`, `#repair-details`, `#btn-repair-close` |
| `#dialog-rename` | `<dialog>` Rename | `#input-rename`, `#btn-rename-save`, `#btn-rename-cancel` |
| `#btn-footer-reset` | "Reset app data" (no ellipsis, owner request) in `#footer`, after the link row (third opener of `#dialog-reset`) | `<button type="button">`, link-styled, `--danger` text, no `aria-haspopup`, no `aria-label`. Same dialog and flow as `#btn-open-reset` (3.7) but there is no sheet behind it |
| `#dialog-reset` | `<dialog>` Reset app data (two steps; opened from `#btn-settings-reset-data`, `#btn-open-reset` or `#btn-footer-reset`) | `data-step="1\|2"`, `#btn-reset-export`, `#btn-reset-continue`, `#btn-reset-confirm`, `#btn-reset-cancel` |
| `#page-how` | `how-it-works.html` root (`<main id="page-how">`) | Section 7 (its own ids are in 7.1 and 7.4) |
| `#page-resources` | `resources.html` root (`<main id="page-resources">`) | Section 8 |

### 2.3 Swatch (one component on the result, the library tile and the saved view)
Anatomy: a solid color chip (true color, no blur, no tint, no opacity), the HEX text, RGB text, share bar and share %. Text color on the chip is chosen
automatically (black or white) by Alex's contrast helper, never lower than 4.5:1.
- The chip is a `<button>` (the swatch chip). A click or Enter or Space copies HEX. Accessible name: see 6.4. `aria-describedby` points to the hidden hint
  "Copies the HEX code".
- A second button "Copy RGB" per swatch (`aria-label="Copy RGB for color 1"`) is the keyboard and touch equivalent of Apple's long-press. No
  long-press-only feature exists. Class names for both: ui-spec crosswalk.
- Visible text always shows: `#E76F51`, `rgb(231, 111, 81)`, `31%` (rounded to whole numbers; under 1% shows "<1%"). The share bar is decoration (`aria-hidden`).
- States: default, hover, focus-visible, copied. When copied, a "Copied" tag appears **beside** the HEX text for 1.5 s (the HEX text stays visible and
  selectable, never replaced); the toast and live region also say it.
- A third button, "Show in photo" (`button[data-role="locate"]`), follows Copy RGB in an unsaved or just-saved result. It is a toggle and the chip still copies. See section 10.
- The palette list is ordered by share, largest first (color object contract).
- Library tiles use a **palette strip** with proportional widths and the same names, not full swatches.

### 2.4 Library tile
Preview thumbnail (or a placeholder with the palette strip only, for imported palettes that have no preview), palette strip, name, date ("4 Dec 2026"),
then three buttons: Favorite (toggle, `aria-pressed`, name `Favorite “Sunset”`), Rename (`Rename “Sunset”`), Delete (`Delete “Sunset”`). The tile's main
button (name, e.g. `Sunset, 6 colors, saved 4 Dec 2026`) opens `#/palette/<id>`. Newest first; the first 50 load, then "Show more" at the end of
the list.

## 3. State inventory

Conventions: **T** = title or message (exact), **B** = body, **Btn** = button labels (first is the primary). Copy uses curly quotes and apostrophes
(’ “ ”) and the ellipsis character (…) exactly as written. "Announce" is the text sent to `#status` (polite) unless the row says assertive. A dash means
none. Every waiting state has a timeout and a next state, every error and blocked state has at least one action, and no waiting state blocks the
rest of the UI. This mirrors `states.json`; differences are listed in 3.9.

### 3.1 Engine (color engine = OpenCV in a worker, never named in copy)

| id | kind | Trigger | User sees (where) | Copy | Recovery | Timeout → next | Announce |
|---|---|---|---|---|---|---|---|
| `engine-loading` | waiting | App start, or Try again | Small inline status in `#banner-engine`, under the toolbar. The rest of the app works | T: Preparing color engine… | None needed. Library browsing and choosing a photo still work | 30 s → `engine-failed` (or `engine-offline` if the browser says it is offline) | Preparing color engine |
| `engine-ready` | idle | `cv-ready` | Banner disappears. No message (quiet success). If a photo was waiting, `extracting` starts | – | – | – | – |
| `engine-failed` | error | `cv-error` or the 30 s limit | Banner with buttons | T: The color engine didn’t start. Try again, or open Repair. · Btn: Try again, Open Repair | Try again re-creates the engine and goes back to `engine-loading`. Open Repair opens `#sheet-repair` | – | The color engine didn’t start |
| `engine-offline` | error | Engine load fails and `navigator.onLine` is false | Banner | T: You’re offline, so the color engine can’t load. Connect to the internet and try again. · Btn: Try again | Try again | – | You’re offline. The color engine can’t load |
| `engine-restarting` | waiting | Restart engine (Repair), or auto-restart after an extraction timeout or a memory error | Inline status in the Repair sheet, or the banner if the sheet is closed | T: Restarting color engine… | – | 30 s → `engine-failed` | Restarting color engine |
| `engine-restarted` | success | `cv-ready` after a restart that the user asked for | Inline in the Repair sheet if it is open (3.10), else toast (3 s) | T: Color engine restarted | – | – | Color engine restarted |

### 3.2 Photo and extraction

| id | kind | Trigger | User sees (where) | Copy | Recovery | Timeout → next | Announce |
|---|---|---|---|---|---|---|---|
| `empty-library` | idle | Library has no palettes | `#library-empty` card. The same text is the tip on the start view's empty state (no onboarding flow) | T: Choose a photo to extract its colors · B: Palettes you save appear here. Your library lives only in this browser on this device. · Btn: Choose photo, Use camera, Try a sample photo (`#btn-empty-sample`, plain) | The three buttons. Try a sample photo goes to `#view-start`, focus on `#btn-sample-photo` (not the `h1`; the person pressed a button that started a wait, and that button's twin is where the status and any error will appear), and starts `sample-loading` at once | – | – |
| `unsupported-file` | error | The file is not `image/*`, or it is over 30 MB | `#start-message` under the drop zone (inline, close to the problem; not a toast, because the user needs time to read it) | Not an image: T: This file isn’t a photo. Choose a JPEG, PNG or WebP image. · Too large: T: This photo is larger than 30 MB. Choose a smaller one. · Btn: Choose another photo | Opens the picker again | – | This file isn’t a photo (or: This photo is too large) |
| `sample-loading` | waiting | Press `#btn-sample-photo` (start view), `#btn-empty-sample` (library empty state), or Try again in `sample-failed` | Inline info banner with a small spinner (decorative, `aria-hidden`) in `#start-message` (`data-state="sample-loading"`), close to the button. `#btn-sample-photo` becomes `aria-disabled="true"` (still focusable). Choose photo, Use camera, the toolbar and the footer stay enabled. Nothing else blocks | T: Loading sample photo… | Choosing a photo, using the camera, or leaving the start view cancels the wait (see "Stale results" below) | One overall 10 s deadline for the request and reading the photo data together → `sample-failed`. On timeout the request is aborted. Constant `TIMEOUTS.sampleMs` = 10000, one budget, not one per step | Loading sample photo |
| `sample-failed` | error | `sample-loading` times out, the network fails, the server answers with an error, or the data can’t be read as an image | Inline error in `#start-message` (`data-state="sample-failed"`), replacing the loading banner. Not a toast (the person needs time to read it). `#btn-sample-photo` is enabled again | T: The sample photo didn’t load. Check your connection, then try again or choose your own photo. · Btn: Try again (`#btn-sample-retry`, primary inside the message), Choose photo (`#btn-sample-choose`) | Try again re-runs `sample-loading`. Choose photo clears the message, moves focus to `#btn-choose-photo`, then opens the file picker (if the picker is cancelled, focus is already on `#btn-choose-photo`) | – | The sample photo didn’t load |
| `decoding` | waiting | A valid file or a camera frame is being read and shrunk | The photo area shows the photo as soon as it can, with the inline status beside or under it (never over the photo) | T: Reading photo… | – | 10 s → `decode-failed` | Reading photo |
| `decode-failed` | error | `createImageBitmap` rejects, or 10 s | Photo area | T: Can’t read this photo. Try a JPEG, PNG or WebP image. · Btn: Choose another photo | New photo | – | Can’t read this photo |
| `extracting` | waiting | Job sent to the engine (auto after a photo, or Update palette) | `#result-status` beside the palette area, indeterminate indicator. The photo stays visible. Choose another photo and Settings stay enabled; Save is disabled | T: Finding colors… | A new photo or Update cancels the wait (the engine is restarted behind the scenes if needed) | 20 s (scales with the image size) → `extract-timeout` | Finding colors |
| `extract-timeout` | error | 20 s without a result. The engine is restarted automatically | `#result-status` in the palette area. The photo stays | T: This took too long. Try fewer colors or a smaller size. · Btn: Try again, Settings | Try again repeats the job. Settings opens `#sheet-settings` focused on Image size | – | Extraction took too long |
| `extract-error` | error | Engine returns `error` (`BAD_INPUT`, `KMEANS_FAILED`, `OOM`, `PROTOCOL`) | `#result-status` | T: Couldn’t find colors in this photo. Try another photo or fewer colors. · Btn: Try again, Choose another photo | As the buttons say | – | Couldn’t find colors in this photo |
| `palette-ready` | success | `result` received | `#palette-list` filled. Focus moves to `#result-title` (see 6.2). Save becomes enabled | T: 6 colors found (use "1 color found" if singular) · Btn: Save to library, Copy all, Update palette | Optional re-run | – | Palette ready, 6 colors |

**Sample photo flow (applies to `sample-loading`, `sample-failed` and the start view's sample group).**
- **What it is.** One bundled photo, `public/samples/nine-patch-quilt.jpg` (generated, CC0), for a person with no photo at hand. It is the same file for everyone, and
  it is fetched from this site only. It is never stored in the library; only a palette the person saves is (rule 6).
- **Success.** The fetched photo goes through the same path as an uploaded photo: `decoding` → `extracting` → `palette-ready` (focus to `#result-title`, 6.2).
  The default palette name is "Nine-patch quilt (sample)" (rule 5). The photo’s `alt` on `#result-photo` is "Sample quilt photo" (instead of "Your photo"), so a person
  who hears it knows it is not theirs. No other special case: the person can Update palette, Save, or choose another photo as usual.
- **Focus on Try again.** Pressing `#btn-sample-retry` removes its own banner, so first move focus to `#btn-sample-photo` (focusable although `aria-disabled`), then
  show `sample-loading`. Focus is never left on `<body>`.
- **Focus after a failure.** If focus is still in the flow (on `#btn-sample-photo`, or anywhere inside `#start-message`, or `#view-start` was just entered by
  `#btn-empty-sample`), move it to `#btn-sample-retry` when `sample-failed` shows, because the error is the next thing to act on. If the person has moved focus
  elsewhere (for example into Choose photo or the toolbar), do not move it: the error text is still announced.
- **Stale results.** If the person leaves `#view-start` during the wait (Library tab, Use camera; Settings does not count because it is a dialog over the
  same view), or chooses their own photo, the request is cancelled and a late answer is dropped without effect: no photo appears, no error shows, nothing is
  announced, and no message is left behind on `#start-message`. Coming back later shows a clean start view (no leftover loading or error). A late error is dropped the same way.
- **One deadline.** The request and reading the photo data share a single 10 s budget (`TIMEOUTS.sampleMs`). When it runs out, the fetch is aborted and `sample-failed` shows. A slow body can no longer add a second 10 s wait.
- **Offline.** No separate state. A failed request with no connection shows `sample-failed`, whose copy already says to check the connection.
- **No second press.** While `sample-loading` shows, `#btn-sample-photo` and `#btn-empty-sample` do not start a second request.
- **Reduced motion.** The spinner becomes static (6.5); the text "Loading sample photo…" carries the meaning.
- **Not a photo.** A response that is not an image (for example an HTML page with status 200, as a catch-all rewrite or captive portal returns) counts as a failure: `sample-failed` shows, never a broken or blank photo. The check is on the response type, not only the status.
- **Increased contrast.** Under `prefers-contrast: more`, the plain sample buttons (`#btn-sample-photo`, `#btn-empty-sample`; `app.css` `.drop-zone .btn--plain, .empty-state .btn--plain`) are underlined, so they read as buttons without relying on color or a glass edge. Testable: with `prefers-contrast: more` emulated, the computed `text-decoration-line` of both is `underline`; without it, `none`.

If the photo has fewer distinct colors than the number requested, show the colors that exist and add under the list: "This photo has only 4 main colors."
(no error).

### 3.3 Saving and the library

| id | kind | Trigger | User sees (where) | Copy | Recovery | Timeout → next | Announce |
|---|---|---|---|---|---|---|---|
| `saving` | waiting | Save tapped | The Save button shows "Saving…" and is `aria-disabled`. Nothing else blocks | T: Saving… | – | 10 s → `save-error` | Saving |
| `saved` | success | Transaction complete | Toast with View. Save button becomes "Saved"; "Choose another photo" becomes primary | T: Saved to library · Btn: View | View opens `#view-library` with the new tile focused. Exit: leaving the Extract view (Library tab, View, opening any palette) clears the saved result (photo and palette released), and the Extract tab then shows `#view-start`; the palette stays in the library (rule 3a). Pressing the Extract tab while on the result does not clear it. "Choose another photo" starts a new photo as before | – | Saved to library |
| `save-error` | error | Any save problem other than quota (rare) | Inline under the Save button. The palette stays on screen | T: Couldn’t save this palette. Try again. · Btn: Try again, Open Repair | Try again | – | Couldn’t save this palette (assertive) |
| `storage-full` | error | `QuotaExceededError` on save or import | Inline under the Save button (palette stays on screen), plus an estimate line when known: "Using 4.8 MB of 5 MB." | T: Storage is full. Export your library or delete old palettes, then save again. · Btn: Export, Open library | Export downloads the backup. Open library lets the user delete old palettes, then come back and save (the unsaved palette is kept in memory while the app stays open) | – | Storage is full (assertive) |
| `library-loading` | waiting | App start, opening the DB | `#library-loading` in the library view. Extraction is not blocked | T: Loading library… | – | 10 s → `db-open-failed` | – (not announced; fast in practice) |
| `library-list` | idle | Palettes exist | Tile grid, count, the "lives only in this browser" note | T (note): Your library lives only in this browser on this device. Clearing site data or using a private window removes it. Export a backup now and then. · count: 12 palettes (1 palette) | – | – | – |
| `db-open-failed` | error | Open throws (private mode, storage blocked, unknown error) or 10 s | `#banner-db`. Extraction still works. Save is `aria-disabled` with the hint "Saving isn’t available right now." | T: The library can’t open. This can happen in a private window or when the browser blocks storage. You can still find colors. · Btn: Try again, Open Repair | Try again re-opens. Repair can export what exists and reset | – | The library can’t open (assertive) |
| `db-blocked` | blocked | `onblocked` during an upgrade | `#banner-db` | T: Close other tabs of this app to finish updating. · Btn: Try again | Close the other tabs, then Try again. The upgrade continues by itself once they close | 10 s → `repair` | Close other tabs to finish updating |
| `db-outdated` | blocked | `onversionchange` (another tab upgraded; this tab closed its connection) | `#banner-db` | T: This app was updated in another tab. Reload to keep working. · Btn: Reload | Reload | – | Reload to keep working |
| `db-version-error` | blocked | `VersionError` (this tab runs an older copy) | `#banner-db` | T: A newer version of this app is available. Reload to get it. · Btn: Reload | Reload | – | A newer version is available. Reload to get it |
| `repair` | error | `db-blocked` timed out, or the DB stays broken | `#banner-db` text changes. The sheet does **not** open by itself (no alert on launch) | Banner T: The library can’t open. Open Repair to export what you can or reset app data. · Btn: Open Repair. Sheet intro (when opened): The library can’t open. Export what you can, then reset app data. | Repair sheet, section 4 | – | The library can’t open |

### 3.4 Delete, undo, rename, favorite, copy

| id | kind | Trigger | User sees (where) | Copy | Recovery | Timeout → next | Announce |
|---|---|---|---|---|---|---|---|
| `deleted` | success | Delete on a tile or the saved view. **No confirmation alert** (common and undoable). The palette is deleted from storage at once (no pending-delete state); Undo calls `restorePalette` to put it back | The tile disappears at once. Toast. Focus moves to the next tile's open button (else the previous, else `#toast-undo`) | T: Deleted “Sunset” · Btn: Undo | Undo button, or Ctrl/⌘+Z while the toast is visible | 6 s → the toast closes and Undo is no longer offered (nothing more to commit). The timer pauses while the toast has hover or focus. A second delete replaces the toast: Undo restores only the latest one | Deleted Sunset. Undo available |
| `restored` | success | Undo | The tile returns to its original position, scrolls into view and gets focus | T: Restored “Sunset” | – | – | Restored Sunset |
| `renaming` | idle | Rename tapped | `#dialog-rename` with one field, prefilled and selected. Cancel / Save | T: Rename palette · field label: Name · Btn: Save, Cancel | Cancel or Esc closes with no change | – | – |
| `rename-empty` | error | Save with an empty name | Inline under the field, `aria-describedby` and `aria-invalid="true"`, focus stays in the field | T: Enter a name for this palette. | Type a name | – | Enter a name for this palette |
| `renamed` | success | Rename saved | Dialog closes, focus returns to that tile's Rename button | T: Renamed to “Forest” (toast, 3 s) | – | – | Renamed to Forest |
| `favorite-on` / `favorite-off` | success | Favorite toggled | Button state flips (`aria-pressed`) | – (visual only) | Toggle again | – | Added “Sunset” to favorites / Removed “Sunset” from favorites |
| `copied` | success | Swatch or Copy HEX | "Copied" tag beside the HEX text for 1.5 s, toast | T: Copied #E76F51 (toast, 2 s) | – | – | Copied #E76F51 |
| `copied-rgb` | success | Copy RGB | Toast, 2 s | T: Copied rgb(231, 111, 81) | – | – | Copied rgb(231, 111, 81) |
| `copied-all` | success | Copy all | Toast, 2 s | T: Copied 6 colors | – | – | Copied 6 colors |
| `copy-error` | error | Clipboard write rejected | Toast, 5 s. The HEX text stays selectable | T: Couldn’t copy. Select the code and copy it yourself. | Select the text | – | Couldn’t copy |

### 3.5 Export and import

| id | kind | Trigger | User sees (where) | Copy | Recovery | Timeout → next | Announce |
|---|---|---|---|---|---|---|---|
| `export-empty` | idle | Library has no palettes | Export is `aria-disabled` with a hint | T: Nothing to export yet. | Save a palette first | – | – |
| `exporting` | waiting | Export tapped | Button shows "Exporting…" | T: Exporting… | – | 15 s → `export-error` | Exporting |
| `export-done` | success | File handed to the browser's download | Toast, 6 s; inline in the Repair sheet or Reset dialog when started from there (3.10) | T: Library exported · B: Saved as palette-library-2026-12-04.json. Small preview pictures aren’t included. | – | – | Library exported, 12 palettes |
| `export-error` | error | Export throws or 15 s | Inline under the buttons | T: Couldn’t export the library. Try again. · Btn: Try again, Open Repair | Try again | – | Couldn’t export the library |
| `importing` | waiting | A file was chosen | Button shows "Importing…" | T: Importing… | – | 15 s → `import-failed` | Importing |
| `import-done` | success | Import written | Toast 6 s. New tiles appear. Focus stays on Import | T: Imported 12 palettes (add "· 3 were already in your library" when some matched by id) | – | – | Imported 12 palettes |
| `import-failed` | error | File isn't valid JSON, `schema` is missing or unknown, or 15 s | Inline | T: This file isn’t a palette backup. Choose a file you exported from this app. · newer schema: T: This backup is from a newer version of the app. Reload this page and try again. · Btn: Choose another file | New file | – | Can’t import this file |

### 3.6 Camera

The "Use camera" button is the only trigger for the permission prompt (HIG privacy: ask when the feature is used). The line under it is the purpose
string: "The camera takes one photo to find its colors. It never leaves this device." (`#camera-purpose`).

| id | kind | Trigger | User sees (where) | Copy | Recovery | Timeout → next | Announce |
|---|---|---|---|---|---|---|---|
| `camera-insecure` | blocked | Page loads where `navigator.mediaDevices` is missing (not HTTPS, or an embedded frame) | `#camera-purpose` is replaced by the message and `#btn-use-camera` is `aria-disabled` (explained, never silently dead) | T: The camera needs a secure page (https). Choose a photo instead. · Btn: Choose photo | Choose photo | – | – (static text on the page; if the disabled button is activated, announce the same text) |
| `camera-asking` | waiting | Tap Use camera. Tracks are not started until the browser answers | `#view-camera` with `#camera-message` | T: Waiting for camera permission… · B: Allow camera access in the address bar. · Btn: Cancel | Cancel returns to the start view | 15 s → `camera-no-answer` | Waiting for camera permission |
| `camera-ready` | success | Permission granted, video playing | Live preview, Take photo is the primary button | T: Point the camera at what you want to capture. · Btn: Take photo, Cancel | – | – | Camera is on. Press Take photo |
| `camera-no-answer` | error | 15 s with no answer | `#camera-message` | T: The camera didn’t respond. Allow camera access in your browser’s address bar, or choose a photo instead. · Btn: Try again, Choose photo | Try again re-asks | – | The camera didn’t respond |
| `camera-denied` | error | `NotAllowedError` | `#camera-message` (text, never only an icon) | T: Camera access is off. Turn it on in your browser’s site settings, or choose a photo instead. · Btn: Choose photo, Try again | Choose photo (file picker). Try again after changing the setting | – | Camera access is off |
| `camera-none` | error | `NotFoundError` | `#camera-message` | T: No camera found. Connect a camera or choose a photo instead. · Btn: Choose photo, Try again | As the buttons say | – | No camera found |
| `camera-busy` | error | `NotReadableError` | `#camera-message` | T: The camera is in use by another app. Close it, then try again, or choose a photo instead. · Btn: Try again, Choose photo | As the buttons say | – | The camera is in use by another app |
| `camera-unavailable` | error | `OverconstrainedError`, `AbortError` or any other error | `#camera-message` | T: The camera can’t start. Choose a photo instead. · Btn: Choose photo, Try again | As the buttons say | – | The camera can’t start |

Camera rules: after Take photo, stop every track at once (the camera light goes off), then run the normal `decoding` → `extracting` flow. Leaving the
view by any route (Cancel, Esc, tab change, Back) also stops the tracks. Every camera error screen has "Choose photo", so a person without a camera
still finishes the task.

### 3.7 Repair, reset and storage

| id | kind | Trigger | User sees (where) | Copy | Recovery | Timeout → next | Announce |
|---|---|---|---|---|---|---|---|
| `repair-open` | idle | `#btn-repair`, or Open Repair in a banner | `#sheet-repair` | See section 4 | – | – | – (dialog title is announced by the browser) |
| `reset-step-1` | blocked | "Reset app data…" in Settings (`#btn-settings-reset-data`) or Repair (`#btn-open-reset`), or "Reset app data" in the footer (`#btn-footer-reset`) | `#dialog-reset` step 1 (alert style). Default focus: Export first. Closing returns focus to the button that opened it. **From the footer there is no sheet:** Cancel or Esc closes only the dialog and focus returns to `#btn-footer-reset` | T: Reset app data? · B: This deletes all saved palettes and settings from this browser. This can’t be undone. Export first to keep a backup. · Btn: Export first, Continue, Cancel | Export first runs the export, then stays on this step and shows "Library exported. You can continue now." inline in the dialog (3.10; no toast behind the modal). Cancel or Esc closes | – | Export your library first? |
| `reset-step-2` | blocked | Continue | Same dialog, step 2. Default focus: Cancel (the safe choice). The destructive button is last and uses the danger style | T: Delete all app data? · B: This deletes every saved palette, preview and setting from this browser. This can’t be undone. · Btn: Cancel, Delete all app data | Cancel | – | Delete all app data? |
| `resetting` | waiting | Delete all app data | Dialog shows "Deleting…" and the buttons are disabled | T: Deleting… | – | 10 s → `reset-blocked` | Deleting |
| `reset-blocked` | error | `onblocked` on delete, or 10 s | Dialog, inline | T: Close other tabs of this app, then try again. · B: If you close them, the app data will be deleted then. · Btn: Try again, Cancel | A blocked delete may still complete when the other tab closes, so the app data can be deleted on its own. Try again re-checks; on completion `reset-done` shows | – | Close other tabs, then try again |
| `reset-pending` | warning | Delete still waiting after Continue, other tabs open | Dialog, inline. Button becomes Close | T: Other tabs of this app are still open. Close the other tabs and the reset finishes by itself. | Close other tabs; `reset-done` shows when it completes | – | Other tabs of this app are still open |
| `reset-done` | success | Database deleted and re-created | Only the dialog closes; the sheet it came from (Settings or Repair) stays open, refreshed, and focus returns to the button that opened the dialog. If the delete finished late (after other tabs closed), the dialog and both sheets close instead. **Opened from the footer** (`#btn-footer-reset`): no sheet exists, so only the dialog closes, in the normal and the late path alike, and focus returns to `#btn-footer-reset` (it lives in the footer, which is never re-rendered). Fallback if that button is somehow missing or not focusable: focus the current view's `h1` (`tabindex="-1"`, 6.2). If the opener of a Settings or Repair reset is gone, focus goes to the current view's h1, never to the footer button. Focus is never left on `<body>`. Start view or library shows `empty-library`. Settings return to defaults. Toast | T: All app data deleted. The app is empty now. | – | – | All app data deleted. The app is empty now |
| `reset-error` | error | Any other failure | Dialog inline | T: Couldn’t delete the app data. Close other tabs and reload the page. · Btn: Reload, Cancel | Reload | – | Couldn’t delete the app data |
| `storage-unknown` | idle | `navigator.storage.estimate` missing | In Repair, storage row | T: Storage details aren’t available in this browser. | – | – | – |

### 3.8 Timeout and toast timings (single source for Loom's `config.js`)

If a row elsewhere in this spec gives a different number, this table wins.

| Wait | Limit | Leads to |
|---|---|---|
| Engine start (`cv-ready`) | 30 s | `engine-failed` / `engine-offline` |
| Engine restart | 30 s | `engine-failed` |
| Sample photo (`sample-loading`): the request and reading the photo data together | 10 s overall (`TIMEOUTS.sampleMs`), the fetch is aborted on timeout | `sample-failed` |
| Reading photo | 10 s | `decode-failed` |
| Finding colors | 20 s (scale with image size) | `extract-timeout` |
| Camera permission | 15 s | `camera-no-answer` |
| Library opens | 10 s | `db-open-failed` |
| Library blocked by another tab | 10 s | `repair` |
| Save | 10 s | `save-error` |
| Export, import | 15 s | `export-error`, `import-failed` |
| Reset app data | 10 s | `reset-blocked` |
| Undo window (`deleted` toast) | 6 s | Toast closes, Undo gone (delete already stored) |
| Copy toasts (`copied`, `copied-rgb`, `copied-all`) | 2 s | Toast closes |
| `copy-error` toast | 5 s | Toast closes |
| `restored`, `renamed`, `engine-restarted`, `reset-done` toasts | 3 s | Toast closes |
| `saved`, `export-done`, `import-done` toasts | 6 s | Toast closes |
| "Copied" tag beside HEX | 1.5 s | Tag disappears |
| Finding the areas of a chosen color (`locate-preparing`, section 10) | 10 s | `locate-timeout` |

Toasts and banners are not live regions; the text goes to `#status`. Toasts pause while hovered or focused.

### 3.10 Feedback while a dialog is open
A modal `<dialog>` makes the page behind inert, so a toast there would be missed or unreachable. Rule: an action that starts **inside** `#sheet-settings`,
`#sheet-repair`, `#dialog-reset` or `#dialog-rename` reports its result in that dialog's inline feedback line (`data-role="feedback"`), next to the button
that was pressed, and keeps it until the dialog closes or the next action. This covers `engine-restarted` ("Color engine restarted"), `export-done`
("Library exported") including "Export first" in `reset-step-1`, `reset-blocked`, `reset-error` and `rename-empty`. The same text still goes to `#status`.
Results that happen after a dialog closes (`renamed`, `reset-done`) use the toast. As a backup, the toast region is a top-layer popover, so a toast
raised while a dialog is open is still visible above it.

### 3.9 Differences from `states.json` (the checked example)
Decided by Atlas:
1. Camera permission limit: **15 s** here (00 §4.2 and skill `browser-image-acquisition`); `states.json` says 20 s.
2. `engine-failed` offers **Try again** (restart the worker, 00 §4.1 step 4) and **Open Repair**; `states.json` offers only Reload. Reload stays in How to recover.
3. Delete is immediate in storage; Undo restores through `restorePalette`. There is no pending-delete state.
4. After a `reset-blocked` timeout the copy says "Close other tabs of this app, then try again." and that the library will be reset once they close.
5. `camera-denied` adds Try again. `unsupported-file` is inline, not a toast (an error needs to stay long enough to read).
6. New states: `engine-offline`, `engine-restarting`, `engine-restarted`, `unsupported-file`, `extract-error`, `saving`, `save-error`, `library-loading`,
   `db-open-failed`, `db-version-error`, `rename-*`, `favorite-*`, `copy-*`, export and import states, camera-insecure/ready/none/busy/unavailable, and the
   reset states.
7. Undo toast is 6 s (HIG example), longer than the 4 s default toast. All other toasts: see 3.8.

## 4. Repair screen (`#sheet-repair`)

A glass sheet (`<dialog>`, title `h2` "Repair", Close button top end `#btn-repair-close`). It is reachable from the toolbar at all times and also when the
engine or the database is broken. It never needs the engine or the database to open (it reads each status separately and shows "Not available" when one
is down). The intro adapts: normal → "Something not working? Try these steps in order."; `repair` state → "The library can’t open. Export what you can, then
reset app data."

Sections, in this order (least to most destructive):

1. **Color engine** (`#repair-engine`)
   - Status row: Ready / Starting… / Didn’t start. Memory: "Engine memory: 128 MB" (from the `info` message `heapBytes`; "Not available" if the engine is down).
   - Button **Restart engine** → `engine-restarting` → `engine-restarted`. Explanation: "Fixes a stuck or slow color engine. Your saved palettes are not touched."
2. **Library** (`#repair-library`)
   - "12 palettes saved in this browser." Button **Export library** (same as `#btn-export`, JSON without previews). Explanation: "Makes a backup file you can import later."
   - **Safari note** (`#repair-safari`, section 4.2). Hidden unless the library error is visible.
3. **Storage** (`#repair-storage`)
   - Used: "Using 4.8 MB of 2.0 GB" (`navigator.storage.estimate()`, approximate; say "about").
   - Persistence (`navigator.storage.persisted()`):
     - Yes → "Protected. The browser keeps your saved palettes unless you clear site data."
     - No → "Not protected. The browser may remove saved palettes if the device runs low on space. Export a backup now and then."
     - Unknown → "Storage details aren’t available in this browser."
   - Note: "Your library lives only in this browser on this device. Clearing site data or using a private window removes it."
4. **Reset app data** (danger zone, last, visually separated). Button **Reset app data…** (`#btn-open-reset`, destructive style, never the default focus)
   → the two-step confirmation in 3.7 (Export first → Continue → Delete all app data). Explanation: "Deletes all saved palettes and settings in this browser."
5. **Technical details** (`#repair-details`, a `<details>`, closed by default; the only place besides the How it works page where technical words appear):
   OpenCV version "OpenCV 4.13.0", engine memory in bytes, database name and version ("palette-extractor, version 1"), site address (origin), and whether
   the page is secure. Include a "Copy details" button so a person can paste them to someone who helps.

Initial focus: the Restart engine button, or in the `repair` state the Export library button. Close returns focus to the control that opened it. Esc closes.

### 4.1 How to recover (user text, shown in Repair under "Need more help?" in a `<details>`, and on `how-it-works.html` under the last heading)

> **If something is stuck or looks wrong, try these steps in order.**
> 1. **Wait a moment.** The first start downloads about 11 MB, which can take a while on a slow connection. After 30 seconds the app tells you if it didn’t start.
> 2. **Try again.** Use the Try again button, or open Repair and choose Restart engine. Your saved palettes are not touched.
> 3. **Reload the page.** This always clears a stuck color engine. Your library stays.
> 4. **Close other tabs of this app.** An older tab can block an update. Then reload.
> 5. **Export your library** from Repair. This makes a backup file.
> 6. **Reset app data** in Repair or Settings. This deletes all saved palettes and settings in this browser, so export first.
> 7. **Still stuck?** Advanced: in Chrome press F12, open the Application tab, choose Storage, tick IndexedDB and select Clear site data. This deletes all
>    saved palettes for this site. Export first if you can.
>
> Your library lives only in this browser on this device. No copy exists on a server.

### 4.2 Safari note: "The library can't open" in Safari on a Mac (added 2026-12-05, fallback if the code fix does not hold)

**Where it lives (decision).** A separate note, **not** a step in 4.1. Reasons: (1) it only applies to one browser and one error, so it should not
lengthen the 7 steps everyone reads; (2) 4.1 is mirrored word for word on How it works and checked by a test, and a separate block leaves that
test and the 7-step list untouched; (3) a person with the error sees the fix next to Export library, not hidden in a closed "Need more help?" disclosure.
Step 7 "Still stuck?" is unchanged (it is Chrome-only and destructive; this note is neither).

**Repair sheet.** Markup: `div.callout#repair-safari[role=group][aria-labelledby=repair-safari-title]` (it reuses the callout look), inside section 2
(Library), after the Export library explanation and **outside** `#repair-help-body` (the parity test reads the first and last `p` of that element).
The title is `p#repair-safari-title` with a `strong` inside (the id is on the `p`), followed by the intro `p` and an `ol.step-list` with 3 `li`.
The `hidden` attribute sits on `#repair-safari` itself and is derived from the banner state: it is not hidden only when `#banner-db` has
`data-state` `db-open-failed` or `repair` (the library can't open). It stays hidden for `db-blocked`, `db-outdated` or `db-version-error`.
No browser sniffing: the title names the browser, so other browsers can skip it. Not announced separately (the banner already announces the error).
Inside the dialog the title is a `p` with `strong`, not a heading, so the sheet's heading order stays unchanged. In the Repair sheet both lists
(the recovery help list and the Safari list) have `class="step-list"`.

**How it works.** Always visible (static HTML). The Safari block goes **last in section 6**, after the "Open the app" link `p`, so the general link
paragraph does not fall under the Safari subsection: `h3#safari`, one intro `p`, one `ol.step-list` with 3 `li`. Same words as the Repair note.

**Copy (final).** Menu path is Apple's wording: Safari → Settings… → Privacy → “Prevent cross-site tracking”.

> **If the library can’t open in Safari** (title)
> This can happen in Safari on a Mac. Try these in order. (intro)
> 1. **Reload the page.** Then check the library again.
> 2. **Export what you can.** Choose Export library in Repair. This makes a backup file.
> 3. **Test one setting, only if you want to.** Choose Safari → Settings… → Privacy, untick “Prevent cross-site tracking” and reload the page. If the
>    library opens, that setting was the cause. Tick it again afterward, because it protects your privacy on every website.

Rules: presented as an optional, temporary test and never as a recommendation (the setting protects every site, so the note says to turn it back on).
Reload and Export come first. No "we". Title and step leads follow section 5 (sentence case, full sentences end with a period). On How it works the steps
say "Choose Export library in Repair", the same words, because the page is outside the app. The privacy line stays true: nothing leaves the device
either way. Unverified: no WebKit here, so the cause and the menu names are from the owner's report and Apple's Safari Settings wording; Vera or the
owner should confirm on a real Mac.

**Constants for `copy.js`:** `SAFARI_TITLE`, `SAFARI_INTRO`, `SAFARI_STEPS` (array of `[bold lead, text]`, as `RECOVER_STEPS`).

## 5. Copy guidelines

- **Voice:** calm, kind, specific. Say what happened and what to do next. Never blame the person ("invalid", "illegal", "you must", "failed to",
  "error occurred" are banned). Never "we" (HIG Writing: unclear who "we" is). Use the thing as the subject: "The camera didn’t respond."
- **Sentence case** everywhere, including buttons and titles ("Save to library", "Choose another photo"). Buttons are verbs. No exclamation marks.
- **Punctuation:** status lines and button labels have no final period ("Finding colors…"). Full-sentence messages end with a period. Errors are full sentences
  that give a next step. Use "…" (one character) for waits. Use curly quotes around names: Deleted “Sunset”.
- **Glossary (use only these words):** palette · color · library · photo · camera · extract (verb, button) · save · delete · undo · export · import · storage ·
  color engine (for the OpenCV worker) · area (one connected part of the photo closest to a color; section 10). American spelling ("color").
- **Never in normal copy:** OpenCV, Wasm, WebAssembly, worker, IndexedDB, quota, k-means, cluster, centroid, Lab, heap, transaction, cache. Exceptions:
  `#repair-details` (OpenCV version, memory, database name) and the How it works page, which explains these words on purpose.
- **Settings labels in plain words:**
  - "Number of colors" (2–12, default 6; the app clamps to this range).
  - "Color matching": **Natural (recommended)** = Lab, **Simple** = RGB. Help: "Natural matches how people see color. Simple is a little faster."
  - "Photo size": 150 / **200 (recommended)** / 300 / 400 px. Help: "Larger sizes can find finer colors but take longer."
  - "Accuracy": Fast (1 try) / **Balanced (3 tries, recommended)** / Careful (5 tries). Help: "Careful takes longer and may give steadier results."
  - Footer of the sheet: "Changes apply to the next photo." Buttons: Done (primary), Reset to defaults.
  - **Danger section** (last in the sheet, below the footer buttons, visually separated): button **Reset app data…** (`#btn-settings-reset-data`, destructive style,
    never the default focus) with the line "Deletes all saved palettes and settings in this browser." It opens the same two-step dialog as Repair (3.7).
  - Settings are saved as soon as they change (the Done button only closes). Cancel is not needed. Reset to defaults is a plain button with no confirmation (it only
    restores four settings).
- **Where messages live:** next to the thing they describe (inline), banners for app-wide problems, toasts only for confirmations. No alert on launch. Alerts
  (`<dialog>`) only for the uncommon, destructive, non-undoable Reset.
- **Numbers and units:** "6 colors", "1 color"; "12 palettes", "1 palette"; dates "4 Dec 2026"; sizes "4.8 MB"; shares as whole percent.
- **Privacy line (footer):** "Photos and palettes stay on this device." Library statement (library header, empty state, Repair, How it works): "Your library
  lives only in this browser on this device."

## 6. Accessibility spec (WCAG 2.2 AA; HIG Accessibility)

### 6.1 Keyboard order
Everything works without a pointer. Tab order follows reading order; no positive `tabindex`. Real elements only (`<button>`, `<a>`, `<input>`, `<dialog>`).

| View | Order |
|---|---|
| Any | `#skip-link` → `#nav-extract` → `#nav-library` → `#btn-settings` → `#btn-repair` → banner buttons (if any) → view content → footer links (How it works → Resources → **Source code** → **`#btn-footer-reset`**, last tab stop of the page) |
| `#view-start` | `#btn-choose-photo` → `#btn-use-camera` → `#btn-sample-photo` → any message button (`#btn-sample-retry` → `#btn-sample-choose` in `sample-failed`). Enter or Space on the primary opens the picker. The drop zone has no tab stop; dropping is a pointer extra |
| `#view-camera` | `#btn-capture` → `#btn-camera-cancel` (Esc cancels). When an error shows, its buttons come first |
| `#view-result` (unsaved) | Photo (not focusable) → swatches (each: copy HEX button, then Copy RGB, then Show in photo; section 10) → `#btn-copy-all` → `#stepper-k` → `#btn-update` → `#input-name` → `#btn-save` → `#btn-new-photo` |
| `#view-library` | `#filter-favorites` → `#btn-export` → `#btn-import` → each tile (open, favorite, rename, delete) → "Show more" |
| Sheets and dialogs | See 6.2 |

### 6.1a Footer (testable numbers)
| Check | Requirement |
|---|---|
| Names | Links: "How it works", "Resources", "Source code". Button: "Reset app data", no ellipsis by owner request, though it still opens the two-step confirmation (visible text = accessible name, no `aria-label`) |
| Source code link | `href` is the repository URL, `rel` contains `noopener`, no `target` attribute |
| Reset button | `type="button"`, no `aria-haspopup`. Enter and Space both open `#dialog-reset` at step 1. Nothing is deleted until step 2 "Delete all app data" |
| Target size | Each of the four footer controls is at least 44 × 44 CSS px (bounding box), at 320 px viewport width too |
| Spacing | Gap between `#btn-footer-reset` and the nearest footer link is at least 24 px when in the same row and at least 16 px (`--space-4`) when wrapped to its own row, measured box to box. They never overlap |
| Contrast | Text at least 4.5:1 against the page background in light (`--danger` #c4271d on #f2f2f7 = 5.15:1) and dark (#ff6961 on #000 = 7.45:1), also with `prefers-contrast: more`. Link text at least 4.5:1 too. No glass behind the footer text |
| Focus | Visible ring, at least 2 px, `--focus-ring`, 3:1 against the footer background, not clipped (offset) |
| Not color only | The button says "Reset app data" and is underlined like the links, so red is not the only cue. The underline is 2 px thick under `prefers-contrast: more` (testable via computed `text-decoration-thickness`). In forced colors it uses system colors and keeps its text and underline |
| Tab order | `#skip-link` … → "How it works" → "Resources" → "Source code" → `#btn-footer-reset` |

Shortcuts: Ctrl/⌘+Z undoes the last delete while the toast is visible. No other single-key shortcuts (avoids 2.1.4 conflicts). Esc closes sheets and the camera, and clears a selected color on the result view when no dialog is open (section 10.6).

### 6.2 Focus
- **Focus is always visible:** a ring at least 2 px thick (Sable uses 3 px) using `--focus-ring`, 3:1 or better against both the glass chrome and the page, in light, dark and high contrast, offset
  so it is never clipped by a rounded corner (WCAG 2.4.7, 2.4.11).
- **Focus is never lost.** After a view change, focus moves to that view's `h1` (`tabindex="-1"`): the result after `palette-ready`, the library tab, and
  the start view on "Choose another photo". After delete, to the next tile (see `deleted` in 3.4). After Undo, to the restored tile. After a dialog closes, back to the
  control that opened it. After Save, focus stays on `#btn-save` (now "Saved", `aria-disabled`, still focusable). After rename, to that tile's Rename button.
- **Sheets and dialogs** use `<dialog>.showModal()`: the page behind is inert, Tab stays inside (focus trap), Esc closes, and focus returns to the opener.
  Loom must still test the trap (older browsers) and add a manual trap if `inert` is not honored. Initial focus: Settings → first control; Repair → Restart
  engine; Rename → the field with text selected; Reset step 1 → Export first; **Reset step 2 → Cancel** (never the destructive button). Each has an
  accessible title (`aria-labelledby` the heading).
- **Focus after the reset dialog closes:** when it was opened from the footer, focus returns to `#btn-footer-reset`. If the opener of a Settings or Repair reset is gone,
  focus goes to the current view's h1, never to the footer button. Focus is never left on `<body>`.
- Dropping a file moves focus to the result heading once the result is ready.
- Sample photo: `#btn-empty-sample` moves focus to `#btn-sample-photo` on `#view-start` (the one exception to "focus the `h1` after a view change"). Try again moves
  focus to `#btn-sample-photo` before its banner is replaced. After `sample-failed`, focus goes to `#btn-sample-retry` if the person is still in this flow. Details in 3.2.

### 6.3 Status and live regions
- **One** polite region, `#status` (`role="status"`, `aria-live="polite"`, `aria-atomic="true"`), present from first paint. Everything in the "Announce" column
  goes there. To re-announce the same text, clear it and set it in the next frame (as in `examples/02-delete-with-undo/library.js`). Toasts and banners are **not**
  live regions (no double announcing). Visible status text (`#result-status`, banners, dialog feedback lines) is plain text, not live.
- **Assertive**, `#status-urgent` (`role="alert"`): only when a person might wrongly believe their data is safe or they cannot continue: `save-error`, `storage-full`,
  `db-open-failed`. Everything else, including `extract-timeout`, camera errors, `sample-loading` and `sample-failed`, is polite because the user is already looking at that area.
- Progress announcements are short and not repeated: say "Finding colors" once, not every stage.

### 6.4 Names and text alternatives
- **Swatch button name:** `Color {i} of {n}, {HEX}, {description}, {share} percent`. Example: `Color 1 of 5, #E76F51, terracotta-ish orange, 31 percent`.
  `{description}` comes from Alex's function (assumed `describeColor(rgb) → string`, e.g. "terracotta-ish orange"; the exact name and signature are Alex's to
  define). If it returns nothing, drop that part (`Color 1 of 5, #E76F51, 31 percent`). Share is a whole number; under 1 shows "less than 1 percent".
- Palette list: `aria-label="Palette, 6 colors"`. Tile open button: `{name}, {n} colors, saved {date}`. Delete / Rename / Favorite include the palette
  name. `#btn-use-camera` describes its purpose line. `#btn-sample-photo` (name "Try a sample photo") is described by `#sample-purpose`; `#btn-empty-sample` has the same visible name and
  needs no description. Dialog titles name the task.
- Photo `alt`: "Your photo". Library thumbnails: `alt=""` (the tile button already has the name). The share bar is `aria-hidden`.
- **Never color alone:** every swatch shows its HEX and percent as text. Error and success states have words and an icon, not color only. Camera
  problems are explained in text (not only a camera icon).
- Language: `<html lang="en">`. Page `<title>` changes per view ("Library · Quilt Color Picker"; name set in 11.1a).

### 6.5 Visual and motion
- **Targets:** 44 × 44 CSS px for every button, tile action, swatch chip and toolbar item (WCAG minimum is 24; 44 is the HIG). Keep 8 px between targets.
- **Contrast:** body text 4.5:1, large text and UI borders 3:1. Over glass, measure against the worst backdrop (a bright and a dark photo). If not
  guaranteed, raise the surface opacity. The HEX text on each swatch chip is black or white, chosen to reach 4.5:1 (Alex).
- **Reduced motion** (`prefers-reduced-motion: reduce`): no sheet slide or spring, no pulsing swatches, no parallax. Use an instant change or a 100 ms fade. The
  "Finding colors…" indicator becomes static text plus a non-animated bar.
- **Reduced transparency / more contrast** (`prefers-reduced-transparency: reduce`, `prefers-contrast: more`): toolbar, sheets, toasts and banners become solid
  (`--surface-solid`) with a visible border. Provide the same solid fallback where `backdrop-filter` is not supported.
- **Reflow and zoom:** works at 320 CSS px width and 200% text zoom with no horizontal scroll (at 320 px the library grid is 1 column and the palette list is 2 columns).
- **Photos and swatches stay solid and true-color.** Glass only on chrome and controls.
- **Timing:** the Undo toast pauses while it has hover or focus (WCAG 2.2.1). Nothing times out silently; every limit leads to a state in section 3.

### 6.6 Test hooks for Vera
Keyboard-only run of: choose photo → save → library → delete → Undo (Ctrl+Z) → rename → export; camera denied; storage full (simulated quota); two tabs (blocked).
axe or Lighthouse in Chromium on all views and sheets; check names of swatches, tiles and dialogs; check that `#status` text changes for every row in 3.x
with an "Announce" value; check focus after each step above; check 320 px reflow and `prefers-reduced-motion`.

## 7. Page outline: "How it works" (`how-it-works.html`, `#page-how`)

The page tells the story of one photo: first as a four-tile overview, then one section per technology (OpenCV.js, WebAssembly, IndexedDB), then recovery,
hosting, accessibility and credits. Plain words first; each technical name is explained the first time it appears (section 5 allows these words on this
page). Same toolbar as the app. Loom pastes the copy below exactly as written (curly quotes and apostrophes included). If this section and the plan draft
differ, this section wins.

> **Update 2026-12-10:** section 11 adds the quilter lede and intro, `h2#techniques` and `h2#how-well`. Where this section and section 11 differ, section 11 wins (11.5 lists the changes).

### 7.1 Page order (top to bottom)

| # | Element | Markup | Id |
|---|---|---|---|
| 0 | Skip link, toolbar (`aria-current="page"` on How it works), back link, title, subtitle | unchanged shell, then `a.page__back`, `h1`, `p.page__lede` | `#page-how` on `main` |
| 1 | Lead paragraph | `p.page__intro` | – |
| 2 | Journey diagram, 4 tiles | `ol.journey[role=list][aria-label]` | – |
| 3 | OpenCV.js section, with its Lab sub-section | `h2`, 2 `p`, `ol.step-list` (4 `li`), 1 `p` note, `h3`, 1 `p` | `#opencv`, `#kmeans` (on step 2 `li`), `#lab` |
| 4 | WebAssembly section, with 2 sub-sections | `h2`, 2 `p`, `h3` + `p`, `h3` + `p` | `#wasm`, `#worker`, `#memory` |
| 5 | IndexedDB section: what is saved, "What this means for you" callout, updates | `h2`, 2 `p`, `aside.callout`, `h3` + 2 `p` | `#indexeddb`, `#privacy` (on the `aside`), `#privacy-title` (its `h3`), `#updates` |
| 6 | When something goes wrong | `h2`, bold intro `p`, `ol.step-list` (7 `li`), outro `p`, link `p`, then the Safari block (`h3`, `p`, `ol.step-list` with 3 `li`) | `#recover` |
| 7 | Where it runs | `h2`, 1 `p` | `#where` |
| 8 | Accessibility | `h2`, 1 `p` | `#a11y` |
| 9 | Credits | `h2`, 1 `p` | `#credits` |
| 10 | Closing cards | `nav.link-cards[aria-label="Where to next"] > ul[role=list] > li > a.link-card` (2 cards), the same markup as `resources.html` | – |

No table of contents. The journey diagram is the overview, and the seven `h2` headings give screen reader users a heading list to jump by. The old `#what`
section is merged into the lead paragraph, so `#what` no longer exists. `#privacy-title` is new (the callout needs a heading id for `aria-labelledby`).

### 7.2 Exact copy

**0. Header**
- `h1`: How it works
- Back link: Back to the app
- `p.page__lede`: Follow one photo from the first tap to a saved palette.

**1. Lead paragraph** (`p.page__intro`)
> Choose a photo or take one with your camera, and the app shows its main colors. Each color comes with a HEX code, its RGB numbers and the share of the photo it covers. Save the palette and it waits in a library on this device. Your photo is never sent anywhere: there is no upload and no account. The four parts below do the work.

**2. Journey diagram** (`ol.journey`, `aria-label="The journey of one photo"`). Each `li.journey__step` holds `span.journey__title` then `span.journey__text`. CSS
adds the number ("1. ") before the title, so the copy has no digits.

| Title (≤ 3 words) | Text (≤ 12 words) |
|---|---|
| Your photo | From a file or the camera, shrunk to 200 pixels on its long side (you can choose 150 to 400). |
| OpenCV.js | Sorts the pixels into piles of similar color. |
| WebAssembly | Runs the sorting at high speed without freezing the page. |
| IndexedDB | Stores each saved palette in this browser, on this device. |

**3. OpenCV.js** (`h2#opencv`): OpenCV.js: the color finder

- `p`: OpenCV is a well-known open-source library for computer vision, the field of getting computers to understand images. OpenCV.js 4.13.0 is that same library prepared to run inside a web page.
- `p`: Picture a patient helper with a big table and a box of paint chips. Every photo goes through the same four steps:
- `ol.step-list`, each `li` is `strong` (lead phrase) + the sentence(s):
  1. **Shrink the photo.** The picture is scaled down to 200 pixels on its long side. A smaller picture has far fewer pixels to look at, so this is quick. Settings has a “Photo size” choice of 150, 200, 300 or 400.
  2. **Sort the pixels into piles.** (`li#kmeans`) Every tiny dot of the picture, called a pixel, joins a pile of dots with a similar color. The method is called k-means, and “k” is the number of piles. “Number of colors” sets it: from 2 to 12, and 6 to start.
  3. **Pick one color per pile and measure it.** Each pile gives one color, the average of its pixels. The app writes it as a HEX code and RGB numbers, works out what percent of the photo the pile covers, and lists the biggest piles first.
  4. **Try more than once.** The first guess for the piles is random, so one run can end a little differently from the next. “Accuracy” repeats the sorting 1, 3 or 5 times and keeps the best result. The default is Balanced, with 3 tries.
- `p` (note): If a photo has fewer distinct colors than you asked for, the app shows the colors that exist and tells you.
- `h3#lab`: Why “Natural” color matching
- `p`: To decide whether two pixels are alike, the app measures the distance between their colors. Plain RGB distance, which mixes red, green and blue, often disagrees with what the eye sees. “Natural” matching, the default, first converts colors to Lab, a color system built so that equal distances look about equally different to people. Palettes come out closer to what you would pick by eye. “Simple” skips the conversion and uses RGB, which is a little faster.

**4. WebAssembly** (`h2#wasm`): WebAssembly: the speed boost

- `p`: Browsers run JavaScript, which is flexible but slow at heavy number work. WebAssembly is a compact program format that a browser can run at close to desktop speed. OpenCV.js is OpenCV converted into that format, so the page needs no server to do the work.
- `p`: The converted engine is large, about 11 MB. The first visit downloads it and shows “Preparing color engine…” while you wait. After that, the browser holds on to the file, so later visits start sooner. If the engine hasn’t started after 30 seconds, the app says so and offers Try again.
- `h3#worker`: Why the page stays smooth
- `p`: Sorting pixels is heavy work. If the page did it by itself, buttons would stop responding until it finished. Instead the work runs in a Web Worker, a separate background thread, so you can keep scrolling and tapping. If it takes longer than about 20 seconds, the app stops it, tells you, and offers Try again.
- `h3#memory`: Cleaning up as it goes
- `p`: WebAssembly gets its own block of memory, and the browser can’t tidy that block on its own. So the app deletes every temporary image it makes as soon as it is done with it. The automated tests extract palettes many times in a row and check that memory use stays flat.

**5. IndexedDB** (`h2#indexeddb`): IndexedDB: your palette library

- `p`: IndexedDB is a database built into every modern browser. A website can use it to keep data on your device, in a space other websites can’t open. Saved palettes stay there after you refresh the page, close the tab or restart the computer.
- `p`: For each palette the app saves its colors (HEX, RGB and share), a small preview picture, its name, its date and whether it is a favorite. Your settings are saved too. The original photo is not kept.
- `aside.callout#privacy` (`aria-labelledby="privacy-title"`)
  - `h3#privacy-title`: What this means for you
  - `ul` (`role="list"`), 4 `li`, each starts with a `strong` lead phrase:
    1. **Private.** There is no server, no account and no tracking. The camera takes one photo when you tap Use camera, then turns off.
    2. **Tied to this browser.** A library saved in one browser doesn’t appear in another browser or on another device.
    3. **Yours to clear.** Clearing site data, using a private window or choosing Reset app data removes the library.
    4. **Easy to back up.** Export saves a backup file, without the preview pictures. Import adds the palettes from a backup file.
- `h3#updates`: Updates and a fresh start
- `p`: The library has a version number. When an update changes how data is stored, the browser upgrades the library the next time the page opens. A tab of the app that is still open on the old version can block that upgrade. The app then asks you to close other tabs, and the upgrade finishes by itself once they are closed.
- `p`: Reset app data deletes every saved palette, preview and setting from this browser. Find it in Repair or in Settings. It asks twice and offers Export first, because it can’t be undone.

**6. When something goes wrong** (`h2#recover`): When something goes wrong

Copy section 4.1 word for word (it is also `RECOVER_INTRO`, `RECOVER_STEPS` and `RECOVER_OUTRO` in `public/js/ui/copy.js`). Do not edit it here.
- Intro: `p` with the bold sentence from 4.1.
- Steps: `ol.step-list` with the 7 steps from 4.1; the bold part of each step is its `strong`.
- Outro: `p` with the last line of 4.1.
- Link `p`: **Open the app** (link to `/`) and choose Repair (the wrench button at the top) to restart the engine, export your library or reset app data.
- Safari block (4.2), **last in the section, after the link `p`**: `h3#safari` (title), `p` (intro), `ol.step-list` with 3 `li` (bold lead in `strong`).
  Same words as 4.2; this block is not part of the 4.1 parity check.

**7. Where it runs** (`h2#where`): Where it runs
- `p`: The app is a small set of ordinary files published on Netlify. Netlify only hands those files to your browser. It never sees your photos, because all the color work happens on your device. The site sets strict security rules and loads nothing from other companies’ servers while you use it.

**8. Accessibility** (`h2#a11y`): Accessibility
- `p`: The app works with a keyboard and with screen readers. It respects your reduced motion, reduced transparency and contrast settings. Every color is shown as text (HEX, RGB and percent), never by color alone.

**9. Credits** (`h2#credits`): Credits
- `p`: Links to the tools and guides behind this app are on the Resources page. (“Resources page” is the link to `/resources.html`.)

**10. Closing cards** (`nav.link-cards[aria-label="Where to next"]`, same markup as `resources.html`)

| Title | Description (≤ 12 words) | Link |
|---|---|---|
| Open the app | Choose a photo and find its colors. | `/` |
| Resources | Tools, guides and documentation behind this app. | `/resources.html` |

**Facts behind the copy (checked against the code):** 200 px default and 150/200/300/400 choices (`LIMITS.sizeOptions`) · 2 to 12 colors, default 6
(`LIMITS`, `DEFAULT_SETTINGS`) · attempts 1/3/5 with default 3 (`LIMITS.attemptOptions`) · 30 s engine start and 20 s base extraction limit
(`TIMEOUTS`; the extraction limit grows with a larger photo size, which the page does not mention) · about 11 MB download · stored: palette, thumbnail
(preview), settings, history; no original photo (`docs/03-indexeddb-storage.md` §2) · Reset app data lives in Repair and Settings (3.7) · Export has no
previews (3.5).

### 7.3 Accessibility and states for this page

- **Headings:** one `h1`, then 7 `h2` in the order above, then `h3` under the section they belong to: `#lab` under `#opencv`; `#worker` and `#memory` under
  `#wasm`; `#privacy-title` and `#updates` under `#indexeddb`; `#safari` under `#recover` (6 `h3`). No level is skipped.
- **Names:** `ol.journey` has `aria-label="The journey of one photo"` and `role="list"` (list styles are removed). `aside.callout#privacy` is named by its `h3`
  through `aria-labelledby="privacy-title"`. The callout `ul` has `role="list"`. The closing `nav` has `aria-label="Where to next"`. `ol.step-list` keeps native
  numbers and needs no role. The back link and toolbar are as on the other content pages.
- **Recovery text = 4.1 word for word.** The page and the Repair sheet show the same intro, 7 steps and outro. Any edit goes in 4.1 and `copy.js` first,
  then here. Vera compares the page with the Repair sheet.
- **Not color alone, no motion:** the tile numbers are text ("1.", "2."), not just a visual. The page has no animation and no script.
- **Keyboard:** tab order is the reading order: skip link, toolbar, Back to the app, the links inside the text ("Open the app" in section 6 and
  "Resources page" in section 9), then the two closing cards. The tiles and the callout are not links and are not tab stops.
- **Targets:** the two closing cards, the back button and the toolbar buttons are at least 44 px tall. Links inside a sentence ("Open the app" in
  section 6 and "Resources page" in section 9) are exempt from the 44 px rule (WCAG 2.5.8, inline exception; decision in log row 192). They still need a
  visible focus ring, and inline links keep the default text line height.
- **Reflow:** the journey tiles sit in 4 columns at viewport 56em and wider, 2 columns at viewport 25em and wider, and 1 column below viewport 25em. The
  tiles stay inside the page column (decision in log row 195). At 1280 px they are one row and at 320 CSS px one column, with nothing scrolling sideways
  (1.4.10). At 200% text zoom at 1280 px nothing is cut off or scrolls sideways (1.4.4). Long words such as "WebAssembly" and "IndexedDB" may wrap inside a
  tile.
- **Surfaces:** tiles, the callout and cards are solid with a hairline edge, no glass on content (section 6.5).
- **Offline or a failed load:** the page is static and needs nothing from the engine or the library. No waiting state exists on it, so no timeout copy is
  needed.
- **Reading level:** short sentences, each technical word explained where it first appears, no "we".

### 7.4 Test hooks for Vera

| Check | Expected |
|---|---|
| Both `/how-it-works` and `/how-it-works.html` | 200, page CSP |
| Order inside `main#page-how` | `.page__back`, `h1`, `.page__lede`, `.page__intro`, `ol.journey`, then the `h2` sections |
| `ol.journey li.journey__step` | 4, with `role=list` and the `aria-label` above |
| `h2` ids in order | `opencv`, `wasm`, `indexeddb`, `recover`, `where`, `a11y`, `credits` (7) |
| `h3` ids | `lab`, `worker`, `memory`, `privacy-title`, `updates`, `safari` (6) |
| Safari block | Last in section 6, after the link paragraph: `h3#safari`, `p`, `ol.step-list` with 3 `li`. Text equals `SAFARI_*` in `copy.js` and 4.2. In the app, `#repair-safari` (`div.callout[role=group]`, title `p#repair-safari-title`) has `hidden` on itself unless `#banner-db` is `db-open-failed` or `repair`, and is outside `#repair-help-body`. Both Repair lists have `class="step-list"` |
| Other ids that must exist | `kmeans` (a `li` in the OpenCV `ol.step-list`), `privacy` (on `aside.callout`). `what` must not exist |
| The first `ol.step-list` (between `#opencv` and `#wasm`) | 4 `li` (OpenCV steps), the second `li` has `id="kmeans"` |
| `#recover` list | 7 `ol.step-list > li`. Intro, steps and outro equal `#repair-help` (whitespace normalized) and 4.1 |
| `nav.link-cards[aria-label="Where to next"] a.link-card` | 2, to `/` and `/resources.html` |
| Words | No "we" or "our" as a word in the page text. No inline `style`, no `<script>` in `main`, no `.glass` in `main` |
| Facts | The page text contains "200 pixels", "about 11 MB", "30 seconds", "about 20 seconds", and "Reset app data" (step 6 of the recovery list reads "in Repair or Settings") |
| Layout | Tiles: 4 columns at viewport ≥ 56em, 2 columns at viewport ≥ 25em, 1 column below; the tiles stay inside the page column. 320 px: no horizontal scroll, tiles in one column. 1280 px: tiles in one row. 1280 px at 200% text: no horizontal scroll |
| Target height | The 2 closing cards, `a.page__back` and the toolbar buttons are ≥ 44 px tall. Links inside a sentence ("Open the app", "Resources page") are exempt (WCAG 2.5.8 inline exception) |
| Console | 0 errors |

## 8. Page outline: "Resources" (`resources.html`, `#page-resources`)

A page of plain links, organized so a first-time visitor can pick a starting point and a returning visitor can scan by topic. The app itself makes no
third-party requests; these are links only the user clicks. Vera: run a link check (HTTP 200) before release, because documentation sites move pages.

### 8.1 Page order (top to bottom)

0. **Header (unchanged).** Toolbar, "Back to the app" (`.page__back`, in the page body right after the toolbar), `h1` "Resources", then the lede, word for
   word: "These links open other websites. This app doesn’t send them anything."
1. **Start here.** Three link cards in `nav.link-cards` with `aria-label="Start here"` (no visible heading; the `aria-label` names the landmark).
2. **The eight sections**, each a `section.link-group` with an `h2`, in this order: This project · OpenCV.js and k-means · WebAssembly and Web Workers ·
   Photos and the camera · IndexedDB, storage and DevTools · Netlify and security · Claude Code and testing · Design and accessibility.

No table of contents: with three cards and eight short sections the page reads in one scroll, and the `h2` headings already give screen reader users a heading
list to jump by.

### 8.2 Rules for every link

- **Label** names the page (not "click here", not a bare URL). Page names such as "Using IndexedDB (MDN)" are allowed in labels because they are the real page
  titles; descriptions follow the copy rules (section 5).
- **Description** is short enough for one line on desktop (wrapping at narrow widths is expected): what you will use the page for. Own words, plain, no "we", no jargon, ends with a period, about 12 words at most. Start with a
  verb or a noun phrase about the user's goal ("Learn how...", "Read how...", "Check how..."). Do not copy the page's own summary.
- **Same tab, `rel="noopener"`, no `target`.** The internal link (How it works) needs no `rel` but has no `target` either.
- Link text is inside the link; the description sits next to it in a `span` and is not part of the link, so a screen reader hears the link name first and the
  description after it. Each link must stay distinguishable by its label alone (WCAG 2.4.4).
- Each URL appears once on the page. All 28 URLs from the previous version stay.

### 8.3 Start here: three cards

Card = `a.link-card` containing `span.link-card__title` and `span.link-card__desc`. The whole card is the link (target at least 44 px tall).

| Title | Description | URL |
|---|---|---|
| Course project guide | The step-by-step guide this project followed. | https://cvfinal-doc-scanner.netlify.app/guide/ |
| Source code on GitHub | Browse every file this app is made of. | https://github.com/elisathRS/ColorPalette-Masks-Contours_CVFinal |
| How it works | Read what happens to your photo, in plain words. | /how-it-works.html (internal) |

### 8.4 Link-to-section table (every URL, in page order)

`B` = `https://github.com/elisathRS/ColorPalette-Masks-Contours_CVFinal`. "New" = not on the previous page. Descriptions below are the proposed copy; Loom may
shorten but not lengthen them.

| Section (`h2`) | Label | URL | New | Description (what you'll use it for) |
|---|---|---|---|---|
| This project | Docs folder | `B/tree/main/docs` | yes | See every project guide in one place. |
| This project | Architecture guide (00-architecture.md) | `B/blob/main/docs/00-architecture.md` | | Learn how the parts of the app fit together. |
| This project | OpenCV.js API and loading (01-opencvjs-api-and-loading.md) | `B/blob/main/docs/01-opencvjs-api-and-loading.md` | | Check how the color engine starts and what it can do. |
| This project | WebAssembly memory and workers (02-webassembly-memory-and-workers.md) | `B/blob/main/docs/02-webassembly-memory-and-workers.md` | | Read how the engine stays fast and frees its memory. |
| This project | IndexedDB storage (03-indexeddb-storage.md) | `B/blob/main/docs/03-indexeddb-storage.md` | | Read how your library is saved in this browser. |
| This project | Netlify deployment (04-netlify-deployment.md) | `B/blob/main/docs/04-netlify-deployment.md` | | See how the site is published and kept safe. |
| This project | Troubleshooting hangs with DevTools (05-troubleshooting-hangs-devtools.md) | `B/blob/main/docs/05-troubleshooting-hangs-devtools.md` | | Follow the steps when something freezes or won’t save. |
| This project | UX spec (ux-spec.md) | `B/blob/main/docs/ux-spec.md` | | Read how every screen, message and wait was designed. |
| This project | UI spec (ui-spec.md) | `B/blob/main/docs/ui-spec.md` | yes | Look up the colors, spacing and glass look of each part. |
| This project | Color rules (color-rules.md) | `B/blob/main/docs/color-rules.md` | yes | See how palette colors are chosen, named and checked. |
| This project | Expert roster (expert-roster.md) | `B/blob/main/docs/expert-roster.md` | yes | Meet the team roles that built this app. |
| This project | Agent brains (agent-brains.md) | `B/blob/main/docs/agent-brains.md` | yes | See how each team member was set up to work. |
| This project | Hand-off log (handoff-log.md) | `B/blob/main/docs/handoff-log.md` | yes | Follow who handed what to whom, and what was reviewed. |
| OpenCV.js and k-means | OpenCV.js tutorials | https://docs.opencv.org/4.13.0/d5/d10/tutorial_js_root.html | | Start here to learn OpenCV in the browser. |
| OpenCV.js and k-means | Using OpenCV.js | https://docs.opencv.org/4.13.0/d0/d84/tutorial_js_usage.html | | Learn how to load it and call it from a page. |
| OpenCV.js and k-means | Hosted opencv.js 4.13.0 build | https://docs.opencv.org/4.13.0/opencv.js | | Get the exact file this app ships with. |
| OpenCV.js and k-means | Changing colour spaces | https://docs.opencv.org/4.13.0/db/d64/tutorial_js_colorspaces.html | yes | See how a photo is converted to another color system. |
| OpenCV.js and k-means | K-Means clustering in OpenCV | https://docs.opencv.org/4.13.0/d1/d5c/tutorial_py_kmeans_opencv.html | | Follow a worked example of the method this app uses. |
| OpenCV.js and k-means | Understanding K-Means clustering | https://docs.opencv.org/4.13.0/de/d4d/tutorial_py_kmeans_understanding.html | | Understand the idea behind it, step by step. |
| WebAssembly and Web Workers | WebAssembly (MDN) | https://developer.mozilla.org/en-US/docs/WebAssembly | | Learn what lets a web page run fast programs like this one. |
| WebAssembly and Web Workers | webassembly.org | https://webassembly.org/ | | Visit the home of the WebAssembly project. |
| WebAssembly and Web Workers | Using Web Workers (MDN) | https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Using_web_workers | | Learn how work runs in the background so the page stays smooth. |
| Photos and the camera | MediaDevices.getUserMedia() (MDN) | https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia | | Read how a page asks to use your camera. |
| Photos and the camera | createImageBitmap() (MDN) | https://developer.mozilla.org/en-US/docs/Web/API/Window/createImageBitmap | | Read how a photo file is opened and read. |
| IndexedDB, storage and DevTools | Using IndexedDB (MDN) | https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Using_IndexedDB | | Learn how a page keeps data in your browser. |
| IndexedDB, storage and DevTools | Storage API (MDN) | https://developer.mozilla.org/en-US/docs/Web/API/Storage_API | | Check how much space a site can use. |
| IndexedDB, storage and DevTools | Storage quotas and eviction criteria (MDN) | https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria | | Find out when a browser may remove saved data. |
| IndexedDB, storage and DevTools | Chrome DevTools: view and change IndexedDB data | https://developer.chrome.com/docs/devtools/storage/indexeddb | | Look inside your saved library when you need to. |
| Netlify and security | Netlify custom headers and the _headers file | https://docs.netlify.com/manage/routing/headers/ | | See how the site’s safety rules are set. |
| Netlify and security | Content Security Policy (MDN) | https://developer.mozilla.org/en-US/docs/Web/HTTP/CSP | | Read how a page limits what it is allowed to load. |
| Claude Code and testing | Subagents (Claude Code) | https://code.claude.com/docs/en/sub-agents | yes | Learn how the team members were defined. |
| Claude Code and testing | Skills (Claude Code) | https://code.claude.com/docs/en/skills | yes | Learn how shared know-how was packaged for the team. |
| Claude Code and testing | Playwright | https://playwright.dev/ | | See the tool that tests the app in a real browser. |
| Design and accessibility | Apple Human Interface Guidelines | https://developer.apple.com/design/human-interface-guidelines/ | | Read the design guidance behind the look and feel. |
| Design and accessibility | HIG: Accessibility | https://developer.apple.com/design/human-interface-guidelines/accessibility | yes | Learn how to design so everyone can use an app. |
| Design and accessibility | Web Content Accessibility Guidelines (WCAG) 2.2 | https://www.w3.org/TR/WCAG22/ | | Check the accessibility standard this app follows. |

Count: 3 cards + 36 table rows = 39 links, 28 existing and 11 new (10 marked "yes" plus the How it works card). Netlify note: the older path https://docs.netlify.com/routing/headers/ redirects to the
one above; Vera checks the new path before release.

### 8.5 States and accessibility for this page

- **Offline or a site is down:** the page itself still works (it is a static page); a link that cannot load shows the browser’s own message. No in-app
  handling and no extra copy.
- **Keyboard:** Tab order follows reading order: skip link, toolbar, Back to the app, cards, then each section’s links. Links show the standard focus ring
  (3:1 or more). No keyboard traps, no custom key handling.
- **Screen reader:** one `main`, `nav` landmark named "Start here", each `section` named by its `h2` through `aria-labelledby`, lists with `role="list"` so
  the item count is announced even with list styles removed.
- **Reflow:** at 320 px wide, cards stack in one column and nothing scrolls sideways; long URLs never show as text, only labels. Targets: cards and list
  links: row 44 px minimum, link text at least 24 px.
- **Surfaces:** cards and groups are solid surfaces with a hairline ring, no glass on content, so text contrast holds over any background (section 6.5).
- **Test hooks for Vera:** count of `nav.link-cards a, section.link-group a` is 39 (`main` holds 40 with `a.page__back`); every external link has `rel` containing `noopener` and no `target`; every `section` has an
  `aria-labelledby` pointing at an existing `h2` id; all 28 old URLs are still present (`git show HEAD:public/resources.html`).

## 9. Definition of done for this spec (what Loom and Vera check)
- Every id in 2.2 exists. Every row in section 3 has a reachable UI, exact copy, an announcement, and (for waits) a working timeout; Vera can drive them from a
  copy file (`js/ui/copy.js`, which Loom builds from section 3 and which mirrors `states.json`).
- One primary button per screen: start = Choose photo · camera = Take photo · result (unsaved) = Save to library, (saved) = none (Copy all is secondary), after
  save = Choose another photo · library = none (Choose photo only in the empty state) · Settings = Done · Repair = none (Restart engine is first but not primary) ·
  Reset step 2 = Cancel is the default and Delete all app data is destructive. Sample photo: the sample buttons are plain, never primary. Only in `sample-failed` does
  Try again take the primary style, inside the message, as the next step of that error (same pattern as the other error rows; Choose photo stays primary of the screen).
- No technical words in normal copy, no "we", no banned blame words (lint with the same regexes as `states.json` verify).
- Section 10 (below) adds its own acceptance criteria (L1 to L24) and also counts toward this definition of done.

## 10. Where this color appears ("Show in photo")

Added 2026-12-10 (Wren). Owner of the idea: Atlas. Readers: Loom builds, Sable styles, Vera tests (ids, copy and criteria L1 to L24 are the test targets).
Sources: sections 2.3, 3, 5, 6 of this file · `knowledge/ux-designer-apple-hig/docs/01` to `05` · task card from Atlas (decisions D1 to D4 below).

The idea in one line: choose a color, and the photo shows where that color is. Everything else on the photo goes dark, the areas of that color get a black-and-white
outline with a blue numbered badge, and a short line says how many areas there are and how much of the photo they cover. It is a way to look, not a way to change anything.

**Copy rules from Alex (color science), adopted 2026-12-10 after the first draft:**
- C1. **Two different percentages, never one label.** The swatch share (for example 31%) is the share of the photo that was sorted into that color, and it keeps its own
  place on the swatch. The number on the status line is the share of the photo covered by the counted areas only (for example 14%). It is never called "share" or "color",
  it is never renormalized to the swatch share, and the areas add up to at most the swatch share. The remainder is the scattered spots (C3).
- C2. **"Closest to this color", never "the color of that object".** The sorting can merge similar hues (a yellow banana can land in an orange color). Copy says the parts of the photo
  *closest to* a color, and never says that a thing in the photo "is" that color.
- C3. **Scattered spots.** When the share of the photo that belongs to the color but is outside every counted area is 1% or more, a quiet second line says "Plus small scattered spots". It carries no number.
- C4. **Say "areas", not "regions"** in copy (plainer). "Region" stays an internal word in this spec and in ids and `data-` attributes.
- C5. **Each area has its own name for screen readers:** "Orange area 1 of 3, 7 percent of the photo" (10.6).
- C6. **Optional hint** "Different shade? Try more colors." (10.5). Off by default.
Differences from my first draft: the status line now shows the **total** of the outlined areas, not "largest"; "regions" became "areas"; the idle, preparing, error and library texts say "closest to".

**Decisions given by Atlas (not re-opened here)**
- D1. The mask and the regions are computed once, after the photo is analyzed, and live only in the current session (in memory).
- D2. The saved library record does not change. A palette opened from the library has no photo, so it has no mask.
- D3. The swatch already copies HEX on tap. This section decides how selection avoids that conflict (10.1).
- D4. Copy is English.

**What this section changes elsewhere (Atlas approved these; each has a one-line cross-reference in 2.2, 2.3, 5, 6.1 and 3.8).** Where this section and an
earlier one disagree about the points below, this section wins for this feature only.
1. 2.2 `#result-photo` says "Nothing is ever drawn over it". New rule: nothing is drawn over the photo **except** the temporary overlay in 10.4, which the
   person asked for and can remove at any moment. The `<img>` itself is never filtered, tinted or re-encoded, and the overlay is a separate layer.
2. 2.3 Swatch: every swatch gets a third button, "Show in photo" (10.1). Chip behavior (tap copies HEX) is unchanged.
3. 6.1 Keyboard order, `#view-result`: each swatch is now copy HEX, Copy RGB, Show in photo (10.6).
4. 5 Glossary: add **area** (one connected part of the photo closest to a color) and the phrase **closest to**. "Region", "mask" and "contour" are internal words and never appear in copy.
5. 6.1 Shortcuts: Esc also clears a selected color (10.6). It is not a character key, so WCAG 2.1.4 does not apply.
6. 3.8 Timeouts: one new row, 10 s for finding regions (10.3).

### 10.1 The interaction, and why it does not collide with copy

**Decision: a separate button on each swatch, "Show in photo", a toggle (`aria-pressed`). The swatch chip keeps copying HEX.**

| Option | Verdict | Why |
|---|---|---|
| A. Separate "Show in photo" button on each swatch (chosen) | Yes | Nothing existing changes, so no regression and no relearning. One visible, named control per color: works with keyboard, touch, voice control and screen readers. No hidden gesture. Same pattern as "Copy RGB" (2.3). |
| B. Long-press the chip | No | 2.3 already forbids long-press-only features (no keyboard, no screen reader, easy to miss). |
| C. A "Find in photo" mode that changes what a tap on a swatch does | No | A mode hides what a tap will do. A person who forgot the mode copies nothing, or highlights by accident. Costs an extra step and a visible mode state to explain. |
| D. Tap the chip to select and copy at the same time | No | Looking around the photo would fill the clipboard and raise a "Copied" toast on every try. Copy must stay a deliberate act. |
| E. Tap selects, and copy moves to a separate button | No | Reverses the behavior people know and the tests already cover (3.4 `copied`). Direct manipulation says a tap on a color copies it. |

The honest trade-off: the person does not tap the chip itself, they tap the button on it. The label says exactly what happens, and "Show in photo" sits
next to "Copy RGB" so the pair reads as "things you can do with this color". Touch users get two more 44 px targets per swatch; the palette keeps its two
columns below 600 px, and the buttons wrap under the share line.

**Selecting.**
- Press "Show in photo" on color 2. Its button becomes pressed (`aria-pressed="true"`), the swatch gets a selected look, the photo dims, outlines appear, the line under
  the photo reports the result (10.5). Focus stays on the button.
- Only one color is selected at a time. Pressing the button of another color switches at once (no clear flash in between). The earlier button becomes not pressed.
- Pressing the pressed button again clears (the "tap the swatch again" rule).
- **Tapping elsewhere clears, with a precise meaning.** Clears: a click or tap on the photo, a click or tap on empty page background inside `#view-result`,
  the **Clear** button, and Esc (10.6). Does **not** clear: using any other control (Copy HEX, Copy RGB, Copy all, the name field, Save, the colors
  stepper, Settings, Repair, the toast). So a person can copy the HEX of the color they are looking at without losing the view. A drag or scroll that starts on the photo does
  not clear (only a completed click or tap does), so scrolling the page on a phone is safe. Clearing by mistake costs one tap to undo, so there is no
  confirmation.
- Things that **end** the selection because the content changed: Update palette (new colors), Choose another photo, a new photo from the camera, or leaving
  the Extract view by any route. These clear without an announcement (the person's own action already announces its result).
- Things that **keep** it: Save (the photo is still on screen and the mask is still in memory, so after "Saved" the buttons still work until the person
  leaves), the toast, opening Settings or Repair, and the engine restarting (the mask is already computed, so it does not need the engine).

### 10.2 Where things go (ids; classes belong to Sable)

| Id or hook | What | Notes |
|---|---|---|
| `button[data-role="locate"]` | The "Show in photo" button, one per swatch, last child of `li.swatch` after Copy RGB | Visible text "Show in photo" (icon optional, hidden from AT). `aria-pressed`. `aria-label="Show in photo for color 1"` (the visible text is the start of the name, WCAG 2.5.3). When pressed it also has `aria-describedby="locate-text"`. 44 px high. `aria-disabled="true"` (not `disabled`, so it stays focusable and explained) only while the colors are being re-found |
| `li.swatch[data-locating="true"]` | The selected swatch | Gets a selected look that is not color alone (ring plus the pressed check on its button). Swatch colors are never dimmed, tinted or blurred |
| `#view-result[data-locating="<index>"]` | Index (0 based) of the selected color; attribute absent when none | Test hook |
| `#locate-overlay` | The overlay layer on top of `#result-photo` (a `<canvas>` or equivalent) | `aria-hidden="true"`, same box as the displayed photo, stays aligned when the window or text size changes. Draws the dim and the outlines |
| `#locate-badges` | Container for the numbers, inside the same layer | `aria-hidden="true"`. Children `[data-role="locate-badge"]`, text "1" to "9" |
| `#locate-status` | The status line under the photo (sibling right after `#result-figure`, before `#result-status`) | Plain text, **not** a live region (6.3). `data-state="idle \| preparing \| one \| many \| small \| unavailable \| timeout \| error"`, plus `data-regions="3"` (number of areas), `data-covered="14"` (whole percent of the photo covered by the outlined areas) and `data-scattered="true"` when the quiet "Plus small scattered spots" line shows. Holds `#locate-areas` (visually hidden list, 10.6). Always reserves room for two lines of text (the main line and the scattered line) and at least 44 px while the feature is available (see 10.2a) |
| `#locate-text` | The text inside it | |
| `#btn-locate-clear` | "Clear", inside `#locate-status` in states `preparing`, `one`, `many`, `small`, `timeout`, `error` | Plain button. Accessible name "Clear", with `aria-describedby="locate-text"` |
| `#btn-locate-retry` | "Try again", only in `timeout` and `error` | Secondary button |

**10.2a No jumping layout.** The status line has a fixed minimum height from the moment the palette is ready (it holds the idle hint). If it grew only when a
color is selected, the swatches would slide down under the person's finger and the next tap would hit the wrong button. The reserved room is two lines (main line plus the scattered line, or the main line wrapping once). Each line must fit
on one line at 320 px wide and 200% text where possible; if a line wraps, the slot still must not grow after the first result appears.
**Accepted exception (Atlas, 2026-12-10, round 2 review):** the rare stack of three note lines (the capped note, "Plus small scattered spots" and the optional hint, which is off by default) may grow the card by one line. Every other state stays inside the reserved room.

### 10.3 State inventory

Conventions as in section 3. Every waiting state has a timeout and a next state. Every error has an action. Nothing here blocks the rest of the screen: copy,
save, the stepper and navigation all keep working in every state.

| id | kind | Trigger | User sees (where) | Copy | Recovery | Timeout → next | Announce |
|---|---|---|---|---|---|---|---|
| `locate-idle` | idle | `palette-ready`, nothing selected, the photo and its mask are in memory | Photo normal. Each swatch has an unpressed "Show in photo". `#locate-status` holds a quiet hint | T: Choose Show in photo to see the parts of the photo closest to a color. | Press a button | – | – |
| `locate-busy` | blocked | Update palette or a new photo is being processed (`extracting`) | The buttons are `aria-disabled="true"`. Any selection was already cleared. The hint stays | Same hint as `locate-idle` | Wait. The colors will come back with `palette-ready` | Follows `extracting` limits (3.8) | – (the palette announcements already cover it) |
| `locate-preparing` | waiting | A color was chosen but its regions are not ready yet (they are computed right after the colors, so this is rare) | Button pressed. `#locate-status` shows an indeterminate indicator, the text and **Clear**. The photo is **not** dimmed yet (never dim before there is something to show) | T: Finding the parts closest to this color… · Btn: Clear | Clear cancels. The result is shown on its own when ready | 10 s → `locate-timeout` | Finding the parts closest to this color |
| `locate-one` | success | Ready, exactly one area | Photo dimmed except the parts closest to that color. One black-and-white outline with a blue badge "1". Pressed button, selected swatch | T: 1 area · 12% of the photo · B (second line, only when the scattered share is 1% or more): Plus small scattered spots · Btn: Clear | Clear, press again, tap the photo, Esc | – | Showing #3A7CA5: 1 area, 12 percent of the photo |
| `locate-many` | success | Ready, 2 or more areas | Dim, one outline plus one badge per area (numbered by size, 1 = largest) | T: 3 areas · 14% of the photo (the total of the 3 areas) · B (second line, same rule): Plus small scattered spots · Btn: Clear | Same | – | Showing #3A7CA5: 3 areas, 14 percent of the photo |
| `locate-many-capped` | success | 10 to 12 counted areas (the engine reports at most 12 areas per color; anything smaller or beyond the cap goes to the scattered remainder) | As `locate-many`, but only the 9 largest get an outline and a badge. The count and the percent in the text include every counted area (at most 12) | T: 11 areas · 30% of the photo · B (second line): Outlining the 9 largest. (then, on its own line, the scattered line when it applies) · Btn: Clear | Same | – | Showing #3A7CA5: 11 areas, 30 percent of the photo. Outlining the 9 largest |
| `locate-small` | success (an honest "nothing to outline") | The color exists but no area reaches the minimum size (10.7), or the mask has no area at all | Photo **is** dimmed so the person still sees where the scattered pixels are. No outlines, no badges, no separate scattered line (the text already says it). If the mask has no pixels at all, the photo is not dimmed and the same text shows | T: Spread in small spots · B: No area is big enough to outline. · Btn: Clear | Same | – | #3A7CA5 is spread in small spots. No area to outline |
| `locate-unavailable` | blocked | A palette opened from the library (saved mode), an imported palette, or any result whose photo is no longer in memory | **No "Show in photo" buttons are drawn** (a row of dead buttons would be noise). `#locate-status` shows the note, directly under the thumbnail or the placeholder strip. The saved thumbnail, if there is one, stays as it is, with no overlay | T: Color locations aren’t saved. Choose the photo again to see the parts closest to each color. | The existing "Choose another photo" button starts a new extraction (the palette in the library is not touched) | – | – (static text; read when reached) |
| `locate-timeout` | error | 10 s in `locate-preparing` with no result | Photo not dimmed. Button not pressed (nothing is shown). `#locate-status` shows the text with the two buttons | T: This took too long. Try again. · Btn: Try again, Clear | **Try again** asks for the same color again. The "Show in photo" button of that color does the same (a keyboard user does not have to go back). Clear dismisses | – | This took too long |
| `locate-error` | error | The regions or mask could not be built or read (any error from the engine or from the data) | Same layout as `locate-timeout` | T: Couldn’t find the parts closest to this color. Try again. · Btn: Try again, Clear | Same. The palette, Copy and Save are unaffected, so the person can still finish | – | Couldn’t find the parts closest to this color |

Timing row for `config.js` (adds to the table in 3.8):

| Wait | Limit | Leads to |
|---|---|---|
| Finding regions for a chosen color (`locate-preparing`) | 10 s | `locate-timeout` |
| Dim and outline appear | 150 ms fade, or instant under reduced motion (10.8) | – |

No toast for showing or clearing: the result is visible at once, so a toast would only repeat it (HIG Feedback: match the weight of the feedback to the
event). No alert and no dialog anywhere in this feature.

### 10.4 The overlay, in words (Sable chooses exact values and token names)

Layers, from the bottom: the photo (`<img>`, untouched), then `#locate-overlay` (dim and outlines), then `#locate-badges`.
- **Dim (contract, ruled by Atlas):** the photo `<img>` is never filtered, tinted or re-encoded. The dim is a separate overlay layer, a canvas drawn from the label map:
  every pixel whose label is not the chosen color (scattered pixels of the chosen color count as chosen, so they stay lit) gets a black scrim of about 60%.
  Pixels of the chosen color are **not** changed in any way: no tint, no brighten, no blur, so the true color stays visible. Under `prefers-contrast: more` the scrim is about 75%.
- **Outline:** one closed outline around each counted area, two-tone **black and white** (color-rules §4, ui-spec §8.3): a black casing about 4 px under a white core about 2 px,
  so it can be seen over a white sky, a black shadow and a blue sea alike (WCAG 1.4.11, 3:1 between its two tones). **Blue is for the badges only.** Under `prefers-contrast: more` the outline is thicker.
- **Badge:** a solid blue circle with a white number, white ring, number at least 14 px and bold, text contrast at least 4.5:1 (white on the accent blue is
  5.4:1). One per region, placed inside the region (Iris supplies an anchor point), nudged so two badges never overlap. The number is the region's rank by
  size (1 = largest). A badge is not a button. It is only a label, so it does not need a 44 px target.
- **Edge case, very dark or very light colors.** When the chosen color is almost black, lit and dimmed pixels look alike. The outline and badges carry the
  meaning there, which is why they exist.
- **Photo scaling.** The mask comes from the small analysis image, so its edges would look blocky when scaled up. **Decision (Atlas, 2026-12-10, round 1 review): keep smooth (bilinear) scaling, `image-rendering: auto`**, replacing the earlier "crisp, no smoothing" rule. The two-tone outline carries the exact edge, so the soft dim edge does not claim more detail than the outline shows.
- **The swatches never dim.** Only the photo does. The selected swatch gets a ring, and every swatch keeps its true color.
- **Alignment.** The overlay must line up with the photo at any window size, at 200% text, and for photos that carry a rotation flag (phone photos). See risk R1.

### 10.5 Exact copy

| Where | Text |
|---|---|
| Button, visible | Show in photo |
| Button, accessible name | Show in photo for color 1 (color number, same pattern as "Copy RGB for color 1") |
| Idle hint | Choose Show in photo to see the parts of the photo closest to a color. |
| Preparing | Finding the parts closest to this color… |
| One area | 1 area · 12% of the photo |
| Several areas | 3 areas · 14% of the photo (total of the counted areas) |
| Scattered spots, second line, only when the share outside the counted areas is 1% or more | Plus small scattered spots |
| Over 9 areas, extra line | Outlining the 9 largest. |
| No area big enough | Spread in small spots / No area is big enough to outline. |
| Optional hint (C6, off by default) | Different shade? Try more colors. |
| Clear button | Clear |
| Try again button | Try again |
| Timeout | This took too long. Try again. |
| Error | Couldn’t find the parts closest to this color. Try again. |
| Unavailable (library) | Color locations aren’t saved. Choose the photo again to see the parts closest to each color. |
| Area name for screen readers (C5) | Orange area 1 of 3, 7 percent of the photo (color word from `describeColor`, the HEX if it has none) |

Notes on the copy:
- "Photo", not "image", because the glossary (section 5) says photo. Atlas's example said "image": say if you want it back.
- The percent on the status line is the share of the whole **photo** covered by the counted areas together (C1). "Counted" means the areas the engine reports (at most 12 per color); 9 or fewer are outlined and numbered. Whole numbers, "<1%" for less than 1 (same formatter as the swatch
  share, so Loom reuses `formatShare`). It is never renormalized: a swatch that says 31% may sit next to a status line that says 14%, because the other 17% is spread in spots
  too small to outline. That gap is why the scattered line exists. The same "of the photo" wording is fine because the swatch number has no label text of its own; the status line never uses the word "share" or "color" for its number.
- The sum must not exceed the swatch share (plus rounding of 1 point). If Iris returns more, that is a bug to fix in the data, not a number to hide.
- **Scattered line (C3):** shown when (swatch share minus the covered share, before rounding) is 1 point or more, in the `one`, `many` and `many-capped` states. No number on it.
- Singular and plural: "1 area", "2 areas".
- **Optional hint (C6), off by default (`config.js` flag `locateHint`).** Text "Different shade? Try more colors." It would show as a quiet line after the status text only when the
  scattered share is large (Alex proposes a threshold, **not yet verified on real photos**: mark it unverified, and keep it off until Vera has checked it on the fixtures and real photos).
  It never replaces any other text and has no button of its own (the colors stepper is right below).
- The visible text of `#locate-text` reads exactly "3 areas · 14% of the photo", with the dot as plain text. There is **no** hidden comma or extra hidden text in that markup. Spoken text comes from the `#status` announcement ("Showing #…: 3 areas, 14 percent of the photo") and from `#locate-areas`.
- In `many-capped` the count and the percent include **all** counted areas (up to 12), not only the 9 outlined ones (C1).
- "Closest to" is deliberate (C2): the status line and every state say "the parts closest to this color", never "the color of that object".
- "Choose the photo again" is accurate: choosing it again runs a new extraction, so the new palette can differ slightly from the saved one. The text does not promise the same colors.
- No "we", no blame, no technical words (no mask, contour, pixel, k-means, cluster). Status lines have no final period; sentences do (section 5).
- The unavailable note uses the curly apostrophe like the rest of the spec (aren’t).

### 10.6 Keyboard and screen reader

**Order (`#view-result`, unsaved or just saved).** Photo (not focusable) → `#locate-status` buttons (Clear, Try again, present only in some states) → for each swatch in order:
copy HEX chip → Copy RGB → **Show in photo** → `#btn-copy-all` → `#stepper-k` → `#btn-update` → `#input-name` → `#btn-save` → `#btn-new-photo`. The overlay and badges are not
focusable. In saved mode: no Show buttons (`locate-unavailable`); the note is plain text.

- **Enter and Space** press "Show in photo" (a native `<button>`).
- **Esc** clears the selection when focus is anywhere inside `#view-result` and no dialog is open (a dialog gets Esc first). It does nothing when nothing is selected.
  It does not move focus.
- **Focus is never lost.** Pressing Show, switching and clearing with the same button leave focus where it is. Pressing **Clear** (the chip is removed or changes), or
  **Try again**, moves focus to the "Show in photo" button of the color that was selected (it is still there). Clearing by tapping the photo is a pointer action and
  moves no focus. Clearing by Update palette follows the existing focus rules.
- **Tab count.** Each swatch now has three tab stops (18 for 6 colors). That is accepted for this version (see risk R2). Nothing in this feature traps focus.
- No arrow-key handling and no custom shortcuts, so nothing conflicts with screen reader keys.

**Names.**
- `Show in photo for color 1`, role button, state pressed or not pressed. When pressed, its description is the status text ("3 areas, 14% of the photo").
- `#locate-overlay` and `#locate-badges` are `aria-hidden="true"`. A number floating over a photo means nothing without seeing the picture.
- **Each area has a name (C5).** `#locate-areas` is a visually hidden `<ol>` inside `#locate-status`, one `<li>` per outlined area (at most 9), in badge order: `Orange area 1 of 3, 7 percent of the photo`.
  **Accepted:** the per-area percents are rounded one by one, so they may not add up to the percent in the status line. No rule forces them to match.
  The color word comes from `describeColor` (6.4), the HEX when it returns nothing (`#3A7CA5 area 1 of 3, 7 percent of the photo`). "of 3" is the number of outlined areas.
  Percent is that one area's share of the whole photo. The list is for browsing with a screen reader and is not read out on its own (it is not a live region). In `small` and `unavailable` it is empty and absent.
  Nothing in it says what the thing in the photo is; it names the color the area is closest to.
  The photo's `alt` stays "Your photo". It does not change per selection (less chatter).
- The selected swatch needs no extra name: the pressed state and the description say it.

**Live announcements.** Everything goes to `#status` (polite), as in 6.3. The visible status line is plain text and is not a live region, so nothing is announced twice.
Announce on: preparing, a result (one, many, many-capped, small), clear (see below), timeout, error. Announce text is in the table in 10.3.
- Clear: **Showing the whole photo** (when the person clears with Clear, Esc, the same button or a tap on the photo).
- Not announced: clearing caused by Update palette, a new photo or leaving the view; showing the idle hint; the unavailable note.
- Switching from one color to another announces only the new result, not a clear first.
- To repeat the same text (the person presses the same color twice quickly), clear `#status` and set it in the next frame, as in 6.3.
- Errors are polite, not assertive: the person is looking at that area (6.3). Nothing here puts their data at risk.

### 10.7 What counts as an area (the contract with Iris and Atlas)

An area (internally a region) is one connected set of the pixels closest to the chosen color. UX asks for:
- Areas sorted by size, largest first. Number 1 is the largest.
- The **total covered share** (sum of the areas that are counted) and each area's own share, both as shares of the whole photo, never renormalized (C1). The scattered share is the swatch share minus the total.
- A **minimum size of 0.5% of the photo's area** (a smaller area is not worth an outline and a badge, and a badge would be larger than the area). Proposed by UX, Iris decides the real threshold. If it changes, only the example numbers in tests change, not the copy.
- An anchor point inside each region for its badge.
- If more than 9 areas, the full count and the shares of all of them (the text counts all), with the outline data for at least the 9 largest.

### 10.8 Motion, transparency, contrast, zoom

- **Reduced motion (`prefers-reduced-motion: reduce`):** the dim and outline appear instantly (no fade), the status indicator in `locate-preparing` is static text plus a non-animated bar, no pulse on the badges or the outline at any time.
  With motion allowed: a 150 ms fade of the dim only. The outline and badges never animate or "draw themselves".
- **Reduced transparency (`prefers-reduced-transparency: reduce`):** `#locate-status` is a solid surface (it is not glass in any case, it sits under the photo, not over it). The dim stays a
  see-through scrim: it is how the feature works, not decoration, so it is kept.
- **Increased contrast (`prefers-contrast: more`):** scrim about 75%, outline thicker, badge ring thicker, status text at the strongest text color.
- **Forced colors:** the photo, dim, outlines and badge fills keep their colors (they carry the meaning; `forced-color-adjust: none` on the overlay). The status line and buttons use system colors. The badge keeps its number text.
- **Contrast of text:** `#locate-text` at least 4.5:1 on its surface in light and dark. The idle hint uses secondary text at 4.5:1 or better. The selected-swatch ring and the pressed look of the button are at least 3:1 against what they touch.
- **Zoom and reflow:** at 320 CSS px and at 200% text the overlay still lines up, the status line wraps to at most two lines, nothing scrolls sideways, "Show in photo" wraps under the share line without being cut off.
- **Not by color alone:** the lit versus dimmed difference is brightness, not hue. The outline is two-tone (black and white) and numbered. The selected swatch has a ring, a pressed check on its button, and the HEX in the description.

### 10.9 Flow

```
 #view-result [palette-ready, photo + mask in memory]                  locate-idle
        │  press "Show in photo" on color 2
        ▼
   regions ready? ──no──▶ locate-preparing ──10 s──▶ locate-timeout ──Try again / Show again──▶ locate-preparing
        │ yes                  │ Clear                  │ Clear                  (error: locate-error, same exits)
        ▼                      ▼                        ▼
   one / many / many-capped / small   ──press same button · Clear · tap photo or empty background · Esc──▶ locate-idle
        │  press "Show in photo" on color 4
        ▼
   switch directly to color 4's result (no clear in between)

 Update palette / Choose another photo / leave Extract ──▶ cleared, silently ──▶ new result ──▶ locate-idle
 Open a palette from the library (saved mode, no photo) ──▶ locate-unavailable (no buttons, note only)
```

### 10.10 Acceptance criteria for Vera

Fixtures (to be built by Alex or Vera, generated, not downloaded): **F1** a photo where one palette color forms exactly 3 separate blocks of about 12%, 5% and 2% of the area. **F2** a
photo where a color forms exactly 1 block of about 20%. **F3** a photo where a color is scattered as single pixels, none reaching 0.5% as one area. **F4** a photo with a color in 11 separate blocks of at least 0.6% each (the engine caps at 12 areas per color; a second variant with 14 blocks must report 12 counted areas, the two smallest going to the scattered remainder).
**F5** a phone-style photo with a rotation flag (EXIF orientation 6). Tolerance for every percent: plus or minus 1 point.

| # | Check | Expected |
|---|---|---|
| L1 | Result of F1 is ready | Each swatch `li` has one `button[data-role="locate"]`, visible text "Show in photo", accessible name `Show in photo for color N`, `aria-pressed="false"`. `#locate-status[data-state="idle"]` shows the idle hint |
| L2 | The swatch chip still copies | Click the chip: clipboard has the HEX, toast "Copied #…", **no** overlay, `#view-result` has no `data-locating`. Copy RGB and Copy all unchanged |
| L3 | Press Show in photo on the F1 color | Within 1 s: button `aria-pressed="true"`, `#view-result[data-locating]` = that index, `#locate-status[data-state="many"][data-regions="3"][data-covered="19"]`, text exactly "3 areas · 19% of the photo" (use the real total of the three blocks, 12+5+2), 3 `[data-role="locate-badge"]` with texts "1","2","3". `#locate-areas` has 3 items such as "Orange area 1 of 3, 12 percent of the photo". The covered percent is not equal to the swatch share (C1) and is never larger than it |
| L4 | Overlay pixels | The dim is a separate canvas drawn from the label map (the `<img>` is never filtered). In `#locate-overlay`, a pixel whose label is the chosen color (inside a counted area **or** scattered) has alpha 0 in the dim layer, and any other pixel has alpha about 0.6 (0.5 to 0.7). The `<img>` has no `filter`, `opacity` or `mix-blend-mode`, and the swatch backgrounds are unchanged |
| L5 | Alignment | The overlay box equals the displayed photo box (±1 px) at 1280 px, at 320 px, and at 200% text. Also true for F5 (the rotated photo): the first region's badge lies inside the region as shown in the photo |
| L6 | One area (F2) | `data-state="one"`, text "1 area · 20% of the photo", one badge "1" |
| L7 | Small spots (F3) | `data-state="small"`, text "Spread in small spots" and "No area is big enough to outline.", photo dimmed, **0** badges, `#btn-locate-clear` present |
| L8 | Over 9 areas (F4) | `data-state="many-capped"` with `data-regions` 11 (never more than 12, also with the 14-block variant, where `data-regions` is 12), exactly 9 badges ("1" to "9"), extra line "Outlining the 9 largest.", `#locate-areas` has 9 items |
| L8a | Scattered line (C3) | On F1 with extra scattered pixels worth 3% of the photo: "Plus small scattered spots" shows, `data-scattered="true"`, and the line has no digits. On F2 (nothing scattered): the line is absent. Covered percent plus scattered never exceeds the swatch share by more than 1 point |
| L8b | Closest to (C2) | No visible or hidden string of this feature says "the color of", "is the color", "object" or "appears" as a claim about what is in the photo. The idle, preparing, error and library texts contain "closest to" |
| L8c | Optional hint (C6) | With the `locateHint` flag off (default) "Different shade? Try more colors." never renders. With it on and a fixture over the threshold, it renders after the status text, is not focusable and has no `aria-live` |
| L9 | Switch | With color 2 selected, press the button of color 4: color 2's button is `aria-pressed="false"`, color 4's is `true`, `data-locating` changes, no cleared state in between (the dim never goes to zero, sampled each frame or with a mutation observer) |
| L10 | Toggle off | Press the pressed button: overlay and badges removed, `data-locating` absent, `#status` says "Showing the whole photo", focus still on that button |
| L11 | Tap elsewhere | Click the photo: cleared as in L10. Click empty background inside `#view-result`: cleared. Click Copy HEX, Copy RGB, the colors stepper, `#input-name` or Save: **not** cleared. A scroll or drag that starts on the photo: not cleared |
| L12 | Clear button | `#btn-locate-clear` clears, and focus moves to the "Show in photo" button of that color (never to `<body>`) |
| L13 | Esc | With focus in `#view-result` and a color selected: Esc clears, focus does not move. With `#sheet-settings` open: Esc closes the sheet only, the selection stays. With nothing selected: nothing happens |
| L14 | Content changes | Update palette, "Choose another photo", Library tab: selection is cleared, `data-locating` absent, **no** "Showing the whole photo" announcement. After Save (button "Saved"), the Show buttons still work |
| L15 | Library | Save F1, open it from the library: no `[data-role="locate"]` in the page, `#locate-status[data-state="unavailable"]` with the exact unavailable text, no overlay, and the saved record is byte-identical to one saved before this feature (no schema or field change). An imported palette behaves the same |
| L16 | Waiting and timeout | With regions made slow on purpose: press Show: `data-state="preparing"`, text "Finding the parts closest to this color…", button pressed, **no** dim. After 10 s (use a faked clock): `data-state="timeout"`, text "This took too long. Try again.", "Try again" and "Clear" present, button `aria-pressed="false"`. Pressing Try again, or the color's own button, goes back to `preparing`. Clear dismisses |
| L17 | Error | With regions forced to throw: `data-state="error"`, exact text, same buttons as L16, Copy and Save still work |
| L18 | Layout stability | The y position of every swatch is identical before and after selecting a color and in every state (±1 px). The status line is at least 44 px tall in `idle` |
| L19 | Announcements | `#status` text in order for L3, L7, L10, L16: "Showing #…: 3 areas, 19 percent of the photo" · "#… is spread in small spots. No area to outline" · "Showing the whole photo" · "This took too long". `#locate-status`, the overlay and badges have no `aria-live` and no `role` that announces |
| L20 | Names and ARIA | axe: no violations in the result view with a color selected. Overlay and badges have `aria-hidden="true"`. The pressed button has `aria-describedby="locate-text"`. Every `[data-role="locate"]` is at least 44 px high and at least 44 px wide (24 px minimum, WCAG 2.5.8) |
| L21 | Keyboard only | Tab order per swatch is chip → Copy RGB → Show in photo. Space or Enter on Show selects, Enter again clears. Esc clears. No keyboard trap. Focus ring at least 3:1 and visible on the button |
| L22 | Reduced motion | With `prefers-reduced-motion: reduce`, computed transition and animation durations on the overlay, badges and the status indicator are 0 (or none). Without it, the only transition is the 150 ms fade of the dim |
| L23 | Contrast and modes | Light, dark, `prefers-contrast: more`, `prefers-reduced-transparency: reduce`, forced colors: `#locate-text` at least 4.5:1, badge text at least 4.5:1, outline is a black casing (about 4 px) under a white core (about 2 px): black against white is at least 3:1 (it is 21:1), and the outline is visible against a white-sky fixture (the black casing shows) and a black-shadow fixture (the white core shows), sampled from the canvas. The badge is the only blue element on the photo and in the status chip: badge fill against white text at least 4.5:1. Under contrast more, dim alpha about 0.75. The two glass layers rule (6.5) is unaffected: `#locate-status` has no `.glass` |
| L24 | Copy lint | All new strings pass the rules of section 5: no "we", no banned blame words, no mask, contour, pixel, k-means, cluster, OpenCV. Singular and plural correct for 1 and 2 areas. The word "region" appears in no visible or hidden string. Photos and swatches contain no text added by this feature |

### 10.12 Risks named in this section
- **R1, alignment.** The photo on screen is the original file shown by the browser, and the mask comes from a small copy decoded separately. If the two treat a
  rotation flag differently, the overlay lands sideways on phone photos. Loom and Iris must decode with the same orientation rule as the `<img>`. Test L5 with F5.
- **R2, tab stops.** Three buttons per swatch makes 18 tab stops for 6 colors. Accepted for now. If testers complain, the next step is one roving group per swatch row, decided by Atlas, not done here.
- **R3, a dark color.** Dimming is hard to read when the chosen color is nearly black. The outline and badges are the backup (10.4).
- **R4, a promise the app cannot keep.** After reopening from the library there is no mask (D2). The note says so in plain words, so nobody thinks the feature is broken.

### 10.11 Out of scope (on purpose)
- Saving masks, outlines or region data in the library, export or import (D2).
- Tapping a point on the photo to find its color (a different feature: pick from photo).
- Selecting more than one color at once, or dragging, resizing or editing a region.
- Showing the overlay in library tiles or on the thumbnail.

## 11. Named user and evaluation (quilter; techniques; test results)

Added 2026-12-10 (Wren). Task card from Atlas; decision D5 (owner-approved default): the named user is a **quilter or fabric crafter**. Readers: Loom builds
the pages, Sable styles, Alex supplies the test set and numbers (`docs/evaluation.md`, not written yet when this was drafted), Vera tests, Atlas freezes
`results.json` with Vera. Sources: sections 5, 6, 7, 10 of this file · `knowledge/ux-designer-apple-hig/docs/01` to `05`.
Where this section and section 7 differ about the How it works page, **this section wins** (section 7 carries a pointer). No UI string in sections 3 to 10 changes.

### 11.1 The problem statement and who it is for

**The person, in their words** (design brief, not shown as copy): "I have a photo of a quilt I love. Which fabrics do I buy, and about how much of each?"

**One-sentence problem statement (S1).** Used word for word in 3 places:
> Helps a quilter pick the fabric colors, and how much of each, from a phone photo.

(Atlas's wording used a dash; the project voice uses commas and colons. Same meaning.)

**Who it's for (W), 3 sentences.** Used word for word on the How it works page and, lightly adapted, in the README:
> It is for quilters and other fabric crafters who have a photo of a quilt, a fabric, a room or a landscape and want to know which fabric colors to buy, how much of each, and where each one sits. The app lists the photo’s main colors with the share of the photo each one covers, and Show in photo outlines where a color sits and counts its patches. The share is a guide to proportions, not yardage: the app does not measure fabric.

**Where it goes**

| Place | Element | Text |
|---|---|---|
| `index.html` start view | `p.view__subtitle` under `h1#start-title` (replaces "Choose a photo and see its main colors as HEX and RGB.") | See each color's HEX code and how much of the photo it covers. (changed in 11.1a) |
| `index.html` `<meta name="description">` | content | Pick the fabric colors in a photo and see how much of it each covers. Everything runs in your browser; photos never leave your device. |
| `index.html` `h1#start-title` and the drop zone | h1 changed (see 11.1a) | h1 becomes "Find the fabric colors in your photo". The drop zone text "Choose a photo to extract its colors" is unchanged. One primary action stays "Choose photo". The first screen stays short. |
| `how-it-works.html` `p.page__lede` (replaces "Follow one photo from the first tap to a saved palette.") | S1 | Helps a quilter pick the fabric colors, and how much of each, from a phone photo. |
| `how-it-works.html` `p.page__intro` (replaces the old lead paragraph) | W + 2 sentences | W, then: Your photo is never sent anywhere: there is no upload and no account. Below, three techniques find and measure the colors, a test shows how well they work, and four parts run it all. |
| `README.md` "Who it's for." paragraph (replaces "Designers, artists, students and anyone…") | adapted W | **Who it's for.** Quilters and other fabric crafters who have a photo of a quilt, a fabric, a room or a landscape and want to know which fabric colors to buy, how much of each, and where each one sits. The app shows the share of the photo each color covers and where it sits and how many patches it forms. It does not calculate yardage. You need only a recent web browser (tested in Chromium, the engine behind Chrome and Edge; other browsers are unverified): there is no account to make and nothing to install. |

**Word choices (decided here)**
- **Share** means "the part of the photo this color covers" (unchanged on the swatch, section 10 C1). On the pages it is explained as "how much of each", with the limit "a guide to proportions, not yardage". Never write "you need X yards", "buy N meters" or any quantity of fabric. No such calculation exists.
- **Patch** is the quilter's word for what the app calls an **area** (section 10, C4). In the app, the status line, ids and strings keep **area** (frozen, tested). On the How it works page and README, write "patches" and define it once, at the first use in 11.2: "Each patch is one area of the photo closest to a color; the app calls them areas." This is the one place both words appear. If Atlas wants "patches" in the app too, that is a change to section 10.5 and to test L24, decided by Atlas, not done here.
- **Do not overclaim:** the count is "patches the app found in the photo", not "pieces in the quilt". Photos have angle, shadow, glare and printed fabric, so the count can be off (11.4 shows how). Say so once, in 11.4.
- No "we", no blame, American spelling, sentence case (section 5).

### 11.1a App name (added 2026-12-10, Wren; supersedes the generic name in sections 1 and 6.4)

**Decision: the app is called "Quilt Color Picker".** Reasons: it names the user (quilt) and the job (pick colors) in three words, in plain language, with no technical word. It is descriptive, not a brand, and uses no Apple or other trademarked asset. Unverified: no trademark search was done; Atlas or the owner should do a quick one before any public launch. "Color Palette Extractor" is retired as a visible name (the word "extractor" is developer talk). It stays only in internal docs and code comments.
It makes no claim beyond the features: no yardage, no "perfect match".

**Exact strings, file by file** (only the name changes in sections 3 to 10; the "· " separator pattern in 6.4 stays, so the view title is "Library · Quilt Color Picker"):

| File and element | Old | New |
|---|---|---|
| `public/index.html` `<title>` | Color Palette Extractor | Quilt Color Picker |
| `public/index.html` `span.toolbar__title` | Color Palette Extractor | Quilt Color Picker |
| `public/index.html` `h1#start-title` | Find the colors in a photo | Find the fabric colors in your photo |
| `public/index.html` `p.view__subtitle` (11.1 had "Pick the fabric colors in a photo and see how much of the photo each one covers.") | see 11.1 | See each color's HEX code and how much of the photo it covers. |
| `public/how-it-works.html` `<title>` | How it works · Color Palette Extractor | How it works · Quilt Color Picker |
| `public/how-it-works.html` `span.toolbar__title` | Color Palette Extractor | Quilt Color Picker |
| `public/resources.html` `<title>` | Resources · Color Palette Extractor | Resources · Quilt Color Picker |
| `public/resources.html` `span.toolbar__title` | Color Palette Extractor | Quilt Color Picker |
| `public/js/ui/copy.js` `appName` (feeds `document.title` in `controller.js`, so "Library · …" and other view titles follow) | 'Color Palette Extractor' | 'Quilt Color Picker' |
| `README.md` line 1 (H1) | Color Palette Extractor: masks and contours (version 2) | Quilt Color Picker: fabric colors from a photo |
| `README.md` line 2 (new, one line under the H1, italic) | none | *Formerly "Color Palette Extractor". A browser tool for quilters; it runs on your device.* (Drop this line if Atlas does not want the old name shown.) |

Subtitle check: the h1 now says "fabric colors in your photo", so the subtitle must not repeat it. The new subtitle adds what the h1 does not (HEX and share), is 12 words, and fits one to two lines at 320 px. The quilter sentence S1 stays on `how-it-works.html` `p.page__lede` and in the README (11.1 table), so the quilter is named on the first screen by the app name, the h1 and the `<meta name="description">`. In 11.1 the subtitle row is replaced by this one.

**Not changed (frozen, say so in the hand-off):**
- IndexedDB database name `palette-extractor` (`js/storage/db.js` `DB_NAME`), `EXPORT_APP = 'palette-extractor'` in `export-import.js`, the probe name in `quota.js`, and the Repair details row "palette-extractor, version 1" (section 4). These are technical identifiers, not product copy; renaming them would orphan every saved library and break import of old export files.
- Export file name `palette-library-<date>.json` stays.
- Design tokens, ids, `public/_headers` and `public/css/app.css` first-line comments carry the old name only in comments; Sable and Harbor may update them whenever they next edit those files, with no review needed.

### 11.2 New section "The three techniques" (`h2#techniques`)

Page position: after the journey diagram, **before** `#opencv`. Reason: this and 11.3 are what the reader came for; the engineering sections follow. Existing sections, ids and copy are unchanged apart from 11.5.

Markup: `h2#techniques`, one `p` intro, then three `h3` each followed by 3 `p` (what it is, how the app uses it, "For you"). Function names in `<code>` (they are explained in the sentence that follows, so nothing is a bare technical word). No script, no image required. The "For you" paragraph starts with `<strong>For you:</strong>`.

**`h2#techniques`: The three techniques**
- `p`: The app finds colors and patches with three techniques from computer vision, the field of getting computers to understand images. Each builds on the one before.

**`h3#technique-kmeans`: Color segmentation: sorting the photo into color piles**
- `p`: Every tiny dot of the photo, called a pixel, joins the pile of dots with the most similar color. The method is called k-means, and “k” is the number of piles. Each pile gives one palette color: the average of its dots. [Link: “See the four steps” to `#kmeans`.]
- `p`: The app writes each color as a HEX code and RGB numbers and measures how much of the photo its pile covers. Two piles that come out as the same HEX code are shown as one color.
- `p`: **For you:** this is your shopping list: the main colors of the photo, biggest first, with the share each one covers. A color with a large share is one to buy more of.

**`h3#technique-masks`: Masks and morphology: finding the patches of one color**
- `p`: A mask is a black-and-white copy of the photo: white where the dots belong to one chosen color, black everywhere else. Real fabric has texture and stitching, so the mask has stray white specks and thin white lines. Morphology cleans that up. The app uses one step called opening: it shrinks every white shape a little, which removes specks and lines less than three dots wide, then grows what is left back to about its size.
- `p`: Connected components then looks at the clean mask and groups white dots that touch, even only at a corner, into one patch each. Each patch is one area of the photo closest to a color; the app calls them areas. The app ignores patches smaller than half a percent of the photo, then counts and measures up to the 12 largest.
- `p`: **For you:** this tells you how many patches a color forms and how big each is, with fabric texture ignored. Three small patches and one large patch call for different amounts of fabric.

**`h3#technique-contours`: Contours: tracing the edge of each patch**
- `p`: A contour is the line around the outer edge of a patch. `findContours` follows that edge in the cleaned mask; holes inside a patch are not traced. `arcLength` measures how long the line is, and the app uses that length to decide how closely the next step must follow the edge. `approxPolyDP` then replaces the jagged, dot-by-dot edge with straight sides, at most 200 corners, so the outline stays clean but true to the shape.
- `p`: The app draws these outlines on your photo when you choose Show in photo, and numbers them, largest first, up to 9.
- `p`: **For you:** you see where each color sits, so you can check that the patches match the quilt you have in mind before you buy.

**Facts checked by Iris (round 2, applied above):** opening removes specks and lines under three dots wide and does not fill holes; patches under 0.5% of the photo are ignored and up to 12 are counted; corners touch (8-connected); `findContours` traces outer edges only; `arcLength` sets the `approxPolyDP` tolerance, with at most 200 corners; outlines are numbered largest first, up to 9. The page must describe what the code does, nothing more.

**Journey tile 1 (how-it-works.html, `li.journey__step` "Your photo"), new `journey__text`** (replaces "From a file or the camera, shrunk to 200 pixels."; 12 words or fewer is waived here, one tile may wrap):
> From a file or the camera, shrunk to 200 pixels on its long side (you can choose 150 to 400).

Section 7.2 row 1 and the 7.4 fact check ("200 pixels") stay true. Loom updates the tile and the 7.2 table text to match.

**Glossary exception:** section 5 and section 10 keep "mask", "contour", "pixel", "k-means" out of **app** copy. How it works is the page that explains these words on purpose, as it already does for k-means and Lab. They appear only here, never in the app UI.

### 11.3 New section "How well it works" (`h2#how-well`)

Page position: right after `#techniques`. Static HTML (recommendation in 11.3.7).

#### 11.3.1 Order inside the section

| # | Element | Markup | Id |
|---|---|---|---|
| 1 | Heading and intro | `h2`, `p` | `#how-well` |
| 2 | What was measured | `h3`, `dl` with 2 pairs | `#measures` |
| 3 | The score: 3 numbers | `h3`, `dl.score` with 3 pairs | `#score` |
| 4 | Per-image results | `h3`, `table` with `caption` | `#results` (on the `table`: `#results-table`) |
| 5 | Honest limit | `p.note` | `#limits` |
| 6 | Where it gets it wrong | `h3`, `p`, 2 `article` cards (each with an `h4`) | `#wrong`, `#wrong-1`, `#wrong-2` |
| 7 | Source of the numbers | `p` with a link to `/eval/results.json` | `#source` |

Heading levels: `h2` then `h3`, with `h4` only inside the two cards. No level is skipped.

#### 11.3.2 Exact copy: intro and measures

**`h2#how-well`: How well it works**
- `p` (intro): To check the app, it was run on {imageCount} test images. A program drew each one, so the right answer is known: which colors it holds and how many patches one chosen color forms. Each image was run {runs} times, and the numbers are averages over those runs. The images look like what a quilter might photograph: patchwork, printed fabric, soft light and shadow. They are not real photographs, so a real photo can score lower.
- Jump-links line (`p.jump`, directly after the intro `p`; also placed under the lede is optional): `Jump to: <a href="#techniques">The three techniques</a> · <a href="#score">The score</a> · <a href="#wrong">Two images it gets wrong</a>`. Reason: a reader must reach the score and the failures without scrolling through the table.

**`h3#measures`: What was measured** (`dl`)
- `dt`: Palette accuracy
- `dd`: The share of the true colors that the app found. A true color counts as found when the palette holds a color within {deltaELimit} ΔE of it. ΔE (say “delta E”) 2000 is a standard score for how different two colors look to people: the lower it is, the closer they look.
- `dt`: Patch count error
- `dd`: For one chosen color in each image, how far the app’s patch count is from the true count, averaged over all images (mean absolute error, in patches). “Exact” is the share of images where the count is exactly right, averaged over {runs} runs.

(Count error is **per image, one target color**, so the page says “images”, not “colors”.)

**`h3#score`: The score** (`dl.score`: three pairs, big number in `dd`, label in `dt`; the order is `dt` then `dd`)

| `dt` (label) | `dd` (value) | `dd` second line (`small`) |
|---|---|---|
| Palette accuracy | {paletteAccuracy}% | {foundColors} of {trueColors} true colors found, on average over {runs} runs |
| Patch count error | {countMae} patches on average | across {countedImages} images |
| Exact patch counts | {countExactPct}% | {countExactN} of {countedImages} images counted exactly, on average over {runs} runs |

Under the three cards: `p`: The two worst images are explained in <a href="#wrong">Where it gets it wrong</a>.

Number formats: whole percent for accuracy and exact share; **one decimal for every count that is an average over runs** ({foundColors}, {countExactN}; drop “.0” only when the value is whole), so the percent and the “x of y” line agree (example: “76%” beside “19.8 of 26 images counted exactly, on average over 5 runs”; never round 19.8 to 20); one decimal for count error ("0.4 patches"; "1 patch" only when the value is exactly 1.0); ΔE limit to one decimal. Never show a bare number: each carries its unit or its "x of y" line, so no value is color-only or unit-less. Order option: the `#score` block may come before `#measures`.

#### 11.3.3 Per-image table (`#results-table`)

`<caption>`: Results for each of the {imageCount} test images. Caption is visible (not visually hidden) above the table, and the table is also named by it.

| Column (`th scope="col"`) | Cell content |
|---|---|
| Image | `th scope="row"`: thumbnail (`img`, 96 × 72 CSS px, `width`/`height` attributes, `loading="lazy"`) next to the name, e.g. "Patchwork 3". The thumbnail's `alt` is the image's `alt` field (11.3.8); the name is plain text next to it |
| True colors | the number of true colors, e.g. "6" |
| Colors found | "5 of 6", or a mean with one decimal such as "3.8 of 4" (average over {runs} runs) |
| Patch count error | "0.5 patches" (the image's mean absolute error for its one chosen color) |
| Result | a text label, never color alone (below) |

**Result labels** (text; a status icon is optional and `aria-hidden`; the word carries the meaning)

| Case (`status` in JSON) | Label |
|---|---|
| `ok` | All colors found, counts right |
| `counts-off` | All colors found, patch counts off |
| `missed` | Missed {n} color (singular) / Missed {n} colors |
| `missed-and-counts-off` | Missed {n} color(s), counts off |

**Averaged runs (found is not a whole number).** Let `missed = total − found`. If found is not whole and `found ≥ total − 0.5`, the label is **Missed a color in some runs**. Otherwise, for a non-whole found, it is **Missed about {n} colors** with {n} = `missed` rounded to the nearest whole number (at least 2 here; “about 1” never appears because it falls in the first case). When found is whole, use the table above. With counts off, append “, counts off” to any of these. Example: 3.8 of 4 → “Missed a color in some runs”; 1.4 of 3 → “Missed about 2 colors”. The label never states a whole number the data does not show.

For the two images shown in 11.3.5, the Result cell ends with the link **See why** (to `#wrong-1` or `#wrong-2`), so a reader who finds a bad row can reach the explanation, and the cards link back (below).

Row order: by image number, as in the JSON. No sorting script. 
Reflow (WCAG 1.4.10): at viewport < 40em, each row becomes a stacked block with a visible label before each value (CSS `display:block` with `data-label`; Sable's call), so there is no horizontal scroll at 320 px. If Sable keeps a real table at that width, the table is wrapped in `div[role="region"][tabindex="0"][aria-labelledby="results-caption-id"]` that scrolls inside itself (allowed exception for data tables); the page itself never scrolls sideways.
Targets: thumbnails and cells are not interactive; "See why" links are inline links (exempt, section 7.3). Dark mode: the table is a solid surface, no glass (6.5).

**`p.note#limits` (honest limit):** These images were drawn by a program under tidy lighting. Real photos add glare, folds, angle and printed fabric, so expect the app to find fewer colors and to miscount patches more often. The score shows how well the method works, not a promise for every photo.

#### 11.3.4 Why a compact table and not a chart

24 or more items, three numbers each, and the reader's question is "is any image bad?": a table answers that and works with a screen reader. The three summary numbers are text, so no chart is needed. If Sable wants a visual, a single thin bar per row for "Colors found" is allowed only if the text "5 of 6" stays beside it.

#### 11.3.5 "Where it gets it wrong" (`h3#wrong`)

- `h3#wrong`: Where it gets it wrong
- `p`: These two images fared worst. For each one: the right answer, what the app said, and why in plain words.

**Choosing the two:** one with the largest palette error (a missed color), one with the largest patch count error (counts), so a reader sees both kinds. If one image is worst on both, Alex picks the second-worst image of the other kind. Alex writes `why` after studying the real output; **no text below is final** until the numbers exist.

**Card anatomy** (`article.fail-card`, `aria-labelledby` = its `h4` id)

1. `h4`: a short title naming the situation, e.g. "Two shades of green became one". Sentence case, no "we".
2. `figure`: the test image (max 320 px wide, `width`/`height` set, `alt` = the image's `alt`), with a `figcaption`: "Test image {id}: {name}". Optional second `figure` with the app's outlines drawn on it (`overlayFile` field; `alt`: "The same image with the app’s outlines drawn on it"). Optional; omit if missing.
3. `dl`, three pairs:
   - `dt` **The right answer** · `dd`: for a palette miss, the true colors as solid swatches with HEX text and share; for a count miss, "{color name}: {truePatches} patches".
   - `dt` **What the app said** · `dd`: the app's colors the same way, or "{color name}: {appAreas} patches".
   - `dt` **Why** · `dd`: 1 to 3 plain sentences (see the drafts below).
4. A link: **Back to the results table** (to `#results-table`).

Swatches in cards are solid and true-color with HEX text, with accessible names like the real swatch (6.4: "#E76F51, coral, 31 percent"), using the existing swatch class. Never tinted, no glass. The visible and accessible text never uses a generic word such as “Share” as a label. For the app’s colors (no color name): `#EBD6A7, 33 percent`; for the true colors: `#78AAD7, sky blue, 33 percent`. The share value never wraps (“33%” on one line).
- Patch-count cards show the range with its reason: `red: 7 to 8 patches (it varied between runs)`.
- `why` is 1 to 3 plain sentences with no measured numbers (ΔE values, run counts, tuning advice); those go in `docs/evaluation.md`.

**Draft `why` text (to be replaced or confirmed by real data; each must be true for the two chosen images)**
- *Palette miss, likely case:* “Two greens in the image are very close. The app asks for {k} colors, and when the photo has more shades than that, it sorts the two nearest shades into one pile and reports their average. The fix in the app: choose more colors in Settings.” (Only keep the fix sentence if a re-run with more colors really fixes it. Alex checks.)
- *Count miss, likely case:* “Two squares of the same color touch along an edge. The app groups touching dots of one color into one patch, so it counted one patch where there are two.” Alternative cause: “A shadow cuts one patch in two. The shadowed part is closest to a darker color, so the patch splits and the count goes up by one.” Or: “A very small patch was smaller than the cleanup step keeps, so it was removed as a speck.”
- Rule: the `why` names the cause in everyday words and links it to a technique when true (“the cleanup step” = opening; “touching dots are grouped” = connected components). Do not blame the person or the photo ("bad photo").

**If real results show no failure** (all images perfect): do not invent one. The two cards show the two lowest-scoring images and say “Still right, but the closest call”. This is unlikely; flag to Atlas if it happens (a perfect score on a generated set suggests the set is too easy).

#### 11.3.6 Source of the numbers (`p#source`)

`p`: The numbers come from running the app’s own method on each test image, with the default settings: {k} colors, {space} matching, {photoSize} pixel photos. Raw results: <a href="/eval/results.json">results.json</a>. How the images were made: <a href="…">docs/evaluation.md</a> on GitHub. (The GitHub link follows the existing "Source code" link in the footer; the repo URL is `https://github.com/elisathRS/ColorPalette-Masks-Contours_CVFinal`, rel="noopener". Loom chooses the exact path.)

The `results.json` link has an accessible name that says it is a file: “results.json (raw data file)”. It is an ordinary link; opening it needs no state.

#### 11.3.7 Static HTML or loading the JSON? (recommendation: static)

**Recommended: static HTML.** The numbers, the table and both cards are written into `how-it-works.html`, generated once from `results.json` by a small script (run by Alex or Vera by hand, not part of any deploy build: there is still no build step) and committed. Reasons:
- No waiting state exists, so there is no spinner, timeout or error copy to design, and the page works offline and with no script (matches 7.3).
- Screen readers and search get the real table at once; the page keeps "no `<script>` in `main`".
- The rubric reader sees the score without waiting.
Cost: the page and the JSON can drift. Vera's test (11.6) recomputes the numbers from `results.json` and fails if they differ.

**If Atlas chooses to load the JSON** (`fetch('/eval/results.json')` in a module script), then:
- The section shows its heading, the intro and the table `caption` at once. The score and table areas hold one status line: `Loading test results…` with the shared spinner, `role="status"`.
- Timeout **8 s** (single source: `config.js` `TIMEOUTS.evalResults`). On timeout or any non-200 or parse error the line becomes: **The test results didn’t load. Check your connection and reload the page.** with a **Reload** button (`btn--secondary`) and the link to `/eval/results.json`. Status announced politely; focus not moved.
- The page body above and below still reads and works. No `<script>` is allowed in `main` today (7.4), so this option needs that rule relaxed for this one script: Atlas decides.

#### 11.3.8 `results.json` fields the page needs (proposal for Atlas and Vera to freeze)

All numbers are raw and unrounded; the page rounds (formats in 11.3.2). All text fields are plain English with no "we".

```json
{
  "schema": 1,
  "generatedAt": "2026-12-10T12:00:00Z",
  "settings": { "k": 6, "space": "lab", "photoSize": 200, "attempts": 3, "runsPerImage": 5 },
  "deltaELimit": 10.0,
  "summary": {
    "imageCount": 24,
    "trueColors": 140,        "foundColors": 128.4, "paletteAccuracyPct": 91.7,
    "countedColors": 24,      "countMae": 0.4,      "countExactN": 18.2, "countExactPct": 75.8,
    "runsPerImage": 5
  },
  "images": [
    {
      "id": "p03",
      "name": "Patchwork 3",
      "file": "/eval/images/p03.png",
      "thumb": "/eval/images/p03-thumb.png",
      "width": 400, "height": 300,
      "alt": "Nine squares in red, blue, green and yellow with soft shadow across one corner",
      "trueColors": [ { "hex": "#C0392B", "share": 0.22, "patches": 3 } ],
      "appColors":  [ { "hex": "#BF3A2D", "share": 0.21, "areas": 3 } ],
      "found": 5, "total": 6,
      "target": { "name": "red", "hex": "#C0392B", "truePatches": 3 },
      "countMae": 0.5, "countExactN": 0.4, "countedColors": 1,
      "status": "ok | counts-off | missed | missed-and-counts-off",
      "missedColors": 1
    }
  ],
  "failures": [
    {
      "imageId": "p03",
      "kind": "palette | count",
      "title": "Two shades of green became one",
      "rightAnswer": "…",
      "appSaid": "…",
      "why": "…",
      "overlayFile": "/eval/images/p03-app.png"
    }
  ]
}
```

Field notes for Atlas and Vera:
- **Invariants the page and tests rely on:** `images.length == summary.imageCount` and is **at least 24**; `summary.trueColors == sum(images[].total)`; `foundColors == sum(found)` (a mean over `settings.runs` runs, so it may have decimals; the page shows one decimal); `paletteAccuracyPct == 100 * foundColors / trueColors`; the count error is **per image, for one target color** (`images[].target`), so `summary.countedColors` is the number of images counted and equals `imageCount`, and `settings.runsPerImage` (also `summary.runsPerImage`) is the number of runs; `images[].countExactN` is the share of runs (0 to 1) whose count was exact, `summary.countExactN == sum(images[].countExactN)` (decimals allowed, shown with one decimal, never rounded to a whole number); `countExactPct == 100 * countExactN / countedColors`; `countMae` is the mean over images of each image’s mean absolute count error (say so in `docs/evaluation.md`). The page text says “images”, never “colors”, for count error. `failures.length == 2`, `failures[].imageId` exists in `images`, and the two are of different `kind` where the data allows.
- `share` is the fraction (0 to 1) of the image, as in the color object (`docs/00-architecture.md`); the page shows whole percent.
- `deltaELimit` is the ΔE2000 limit used to count a color as found (Alex sets it; the page quotes it).
- `trueColors[].patches` and `appColors[].areas` are the true and found patch counts; for `appColors` they come from the same pipeline as Show in photo (up to 12 areas per color, section 10.5), so the score reflects what the user sees.
- Image files are same-origin, small (full image at most 400 px wide, thumb 96 × 72 or 192 × 144), PNG or WebP, with explicit `width`/`height`. No third-party origin (CSP).
- `alt` is written per image, 125 characters or fewer, naming the content, not "test image".
- `status`, `missedColors` and each label are precomputed so the page logic is a copy, not a calculation.

#### 11.3.9 Placeholder map

| Placeholder | JSON path |
|---|---|
| {imageCount} | `summary.imageCount` |
| {deltaELimit} | `deltaELimit` (one decimal) |
| {paletteAccuracy} | `summary.paletteAccuracyPct` (whole %) |
| {foundColors} | `summary.foundColors` |
| {trueColors} | `summary.trueColors` |
| {countMae} | `summary.countMae` (one decimal) |
| {countedImages} | `summary.countedColors` (number of images counted; one target color per image, equal to `imageCount`) |
| {runs} | `settings.runsPerImage` (also `summary.runsPerImage`) |
| {countExactPct} | `summary.countExactPct` (whole %) |
| {countExactN} | `summary.countExactN` (one decimal, e.g. 19.8) |
| {k}, {space}, {photoSize} | `settings.k`, `settings.space` (shown as “Natural” for `lab`, “Simple” for `rgb`), `settings.photoSize` |
| {id}, {name} | `images[].id`, `images[].name` |
| {truePatches}, {appAreas} | the failure's color entries |
| {n} | `images[].missedColors` |

### 11.4 Accessibility for the new content (WCAG 2.2 AA)

- **Headings:** `h1`, then `h2#techniques`, `h2#how-well`, then the existing 7 `h2`. Under `#techniques`: 3 `h3`. Under `#how-well`: `h3#measures`, `h3#score`, `h3#results`, `h3#wrong` (4 `h3`) with 2 `h4` in the cards. No level skipped. One heading per card, so a screen reader user can jump card to card.
- **Table:** real `table` with visible `caption`, `th scope="col"` for 5 headers, `th scope="row"` for each image name. No merged cells. No sorting widget. Result is text.
- **Images:** every thumbnail, card image and overlay has an `alt` that describes content (not "image"). A decorative status icon has `alt=""`/`aria-hidden`. Images carry `width` and `height`.
- **Color is never the only cue:** the score and results are numbers and words; swatches in cards carry HEX text and an accessible name (6.4).
- **Numbers read well:** write "91%" not "91 %"; units are words ("0.4 patches"). `dl.score` is a real description list so each number is announced with its label.
- **Keyboard:** the only new tab stops are the "See why" links, the "Back to the results table" links and the `results.json` link (plus the scroll region if Sable uses it). Tab order follows reading order. Visible focus ring (3:1). In-sentence links are exempt from 44 px (7.3); links inside table cells and the card back link are ≥ 24 px tall at least (WCAG 2.5.8) and Sable should aim for 44.
- **Reflow:** 320 px no sideways page scroll; 200% text at 1280 px nothing cut off (as 7.3). The score `dl` is 3 columns at viewport ≥ 40em, 1 column below.
- **Motion and transparency:** none; solid surfaces; nothing animates.
- **States:** static page, so no loading or timeout state. A broken thumbnail still leaves the name and numbers in the row (alt shown). Offline: works (same files).
- **Reading level:** short sentences, ΔE and “mean absolute error” explained where they first appear; "we" never used.

### 11.5 Changes to section 7 (How it works)

1. `p.page__lede` and `p.page__intro`: as in 11.1.
2. New `h2#techniques` and `h2#how-well` after the journey diagram, before `#opencv`. The `h2` order becomes: `techniques`, `how-well`, `opencv`, `wasm`, `indexeddb`, `recover`, `where`, `a11y`, `credits` (9). `h3` ids add `technique-kmeans`, `technique-masks`, `technique-contours`, `measures`, `score`, `results`, `wrong` (13 in all, with the existing 6).
3. The journey diagram and its four tiles are unchanged. Its intro sentence ("The four parts below do the work") is replaced by the last sentence in 11.1.
4. Page text must still contain the facts in 7.2 ("200 pixels", "about 11 MB", "30 seconds", "about 20 seconds", "Reset app data").
5. The rule "No `<script>` in `main`" stays if static is chosen (11.3.7).
6. Glossary: add **patch** (page and README only; the app says area) and the techniques' words (mask, morphology, opening, connected components, contour, `findContours`, `arcLength`, `approxPolyDP`) as allowed **on How it works only**.
7. Closing cards: unchanged.

### 11.6 Acceptance criteria and test hooks for Vera

| # | Check | Expected |
|---|---|---|
| Q1 | Problem statement | `index.html` subtitle, How it works lede and `README.md` all contain the quilter text in 11.1. How it works lede equals S1 exactly. README no longer contains "Designers, artists" |
| Q2 | No overclaim | Page text and README contain "not yardage" (page) / "does not calculate yardage" (README). No "yards", "meters" or "how much fabric to buy" as a quantity anywhere |
| Q3 | Headings | `h2` ids in order: `techniques`, `how-well`, `opencv`, `wasm`, `indexeddb`, `recover`, `where`, `a11y`, `credits`. `#techniques` has 3 `h3` (`technique-kmeans`, `technique-masks`, `technique-contours`). `#how-well` has `h3` ids `measures`, `score`, `results`, `wrong`. No skipped level |
| Q4 | Techniques text | Page contains `findContours`, `arcLength`, `approxPolyDP`, "opening", "connected components", "k-means". Each of the 3 technique blocks has a paragraph starting "For you:" |
| Q5 | Numbers match the file | Every number in `#score`, the table and the intro equals the value recomputed from `public/eval/results.json` (formats in 11.3.2). No `{` or `}` and no "NaN", "undefined" or "null" in the page text |
| Q6 | Test set size | `images.length >= 24` and the table has `images.length` body rows, each `th[scope=row]` name unique |
| Q7 | Table a11y | `table#results-table` has a visible `caption`, 5 `th[scope=col]`, one `th[scope=row]` per row; every `img` has a non-empty `alt` (≤ 125 characters) and `width` and `height`. Result cell text is one of the 4 labels |
| Q8 | Failure cards | Exactly 2 `article` in `#wrong`, each with `h4`, an image with `alt`, `dl` with the three `dt`s ("The right answer", "What the app said", "Why"), and a link back to `#results-table`. Each card's `imageId` exists, its row in the table has a "See why" link to the card, and the two cards have different `kind` where the data allows |
| Q9 | Images local | All image `src` values are same-origin and return 200; no third-party origin (CSP unchanged) |
| Q10 | Reflow | 320 px: no horizontal page scroll with the table; 1280 px at 200% text: nothing cut off |
| Q11 | Contrast and modes | Text 4.5:1, borders 3:1 in light and dark, forced colors; swatches in cards are solid true-color (sampled pixel equals the HEX). With `prefers-contrast: more`, `#btn-sample-photo` and `#btn-empty-sample` have computed `text-decoration-line: underline` (none otherwise) |
| Q12 | Copy lint | No "we" or "our" as words; no banned blame words (5); technical words appear only in `#techniques` and the existing How it works sections, never in the app UI. "patch" appears on the pages and README, "area" in the app |
| Q13 | No wait, no script | If static: no `<script>` in `main`, no `fetch` of the JSON, page text complete with JS off. If fetch is chosen: the 8 s timeout and error copy in 11.3.7 exist and are tested by blocking the file |
| Q14 | Console | 0 errors on `/how-it-works.html` |

### 11.7 Risks named in this section

- **R5, numbers drift.** Static HTML and `results.json` can disagree after a re-run. Q5 catches it; the script that writes the HTML should be committed with the JSON.
- **R6, a generated set flatters the app.** Drawn images are easier than photos. The honest limit (11.3.3) says so. If Atlas can add 3 to 5 real, license-clean photos with hand-counted answers as a clearly separate "Real photos" row group, the claim gets stronger; not required here.
- **R7, patch is not area.** Two words for one thing across the pages and the app. Defined once at first use (11.2). Decision for Atlas: keep (recommended, no change to frozen UI copy and tests) or rename in the app.
- **R8, the technique copy can drift from the code** (11.2, "Facts to confirm"). Iris confirms before Loom pastes.
- **R9, the `why` texts are drafts.** They are examples of the form, not findings. Alex supplies the cause from real output.
- **R10, the "worst two" can be one image.** Rule in 11.3.5 picks the second-worst of the other kind.
- **R11, a ΔE limit that is too loose makes accuracy look good.** Alex sets `deltaELimit` and justifies it in `docs/evaluation.md`; the page quotes it so the claim is checkable.

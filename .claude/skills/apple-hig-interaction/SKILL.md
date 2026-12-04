---
name: apple-hig-interaction
description: "Apple Human Interface Guidelines–style interaction design for the Color Palette Extractor: primary flow (choose photo or camera → extract → review → save), progressive disclosure, feedback for every action, empty/loading/error/recovery states, undo, plain-language copy. Use when designing or reviewing flows, screens, states and wording."
---

# Apple HIG–style interaction design (skill S12)

Context: `docs/00-architecture.md` §4 (flow), `docs/05-troubleshooting-hangs-devtools.md` (failure states).

## Principles applied to this app
- **One clear primary action per screen.** Home has "Choose Photo" (primary) and "Take Photo" (secondary). The result screen has "Save to Library".
- **Progressive disclosure.** k, color space, sample size and attempts live in a Settings sheet with sensible defaults (k=6, Lab, 200 px).
- **Immediate, honest feedback.** Show the selected image at once. Name the progress ("Preparing…", "Finding colors…"). Every wait has a timeout message.
- **Direct manipulation.** Tap a swatch to copy HEX and confirm with a short toast. Long-press or a secondary action copies RGB.
- **Forgiveness.** Deleting a palette offers **Undo** (about 5 s) before the delete is committed. Reset library needs confirmation and offers Export first.
- **Consistency.** Use the same swatch component on the result, library tile and detail views.

## Required state inventory (each needs a design)
Engine loading · engine failed (Retry) · empty library · extracting · extraction timeout · camera permission prompt /
denied / not found · storage full · DB update blocked ("close other tabs") · new version ready ("reload") ·
offline after first load · Repair screen (restart engine, export, reset, storage info).

## Copy rules
Use short plain sentences with no jargon ("OpenCV", "IndexedDB", "Wasm" never appear in user copy) and say what the user can do next.
State clearly that the library lives only in this browser on this device.

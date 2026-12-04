---
name: vanilla-js-architecture
description: "Front-end architecture for the static app with native ES modules and no bundler: layers L1–L6, file layout under public/, small observable state store, controller that owns jobs and timeouts, error mapping, the no-infinite-spinner rule. Use when creating or reorganizing modules, wiring UI to engine and storage, or reviewing structure."
---

# Vanilla JS app architecture (skill S11)

Source of truth: `docs/00-architecture.md` §2–§3 and §6.

## Layers and dependency rule
L1 UI (`js/ui/*`) → L2 controller/state (`js/app/*`) → {L3 image (`js/image/*`), L4 compute (`js/compute/*` + worker),
L5 storage (`js/storage/*`)}. L6 is delivery (Netlify). **L3, L4 and L5 never import each other.** The controller passes plain data between them.

## Rules
- Native ES modules: `<script type="module" src="/js/main.js">`. No build step is required. Paths are absolute from `/`.
- The worker is the exception: `public/cv.worker.js` is a classic script (see `opencvjs-loading-readiness`).
- `js/app/config.js` holds every constant (OPENCV_URL, DB_NAME/VERSION, timeouts, defaults, limits). No magic numbers elsewhere.
- `js/app/state.js` is a tiny observable store `{ engine, job, currentPalette, library, settings }`. UI views subscribe and render.
- The controller allows **one extraction at a time**, maps errors to user messages, and puts a **timeout on every await** of an external event.
- UI modules don't call OpenCV or IndexedDB directly.
- kebab-case file names, with one responsibility per module.
- Every new module comes with a test (see `automated-testing`).

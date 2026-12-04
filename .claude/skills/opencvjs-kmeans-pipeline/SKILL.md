---
name: opencvjs-kmeans-pipeline
description: "OpenCV.js 4.13.0 palette pipeline for the Color Palette Extractor: matFromImageData, resize, cvtColor (RGBA2RGB, RGB2Lab), N×3 CV_32F samples via data32F.set, cv.kmeans, reading centers and labels. Use when writing or reviewing worker/extract-palette.js or any code that calls cv.*."
---

# OpenCV.js k-means palette pipeline (skill S1)

Source of truth: `docs/01-opencvjs-api-and-loading.md` (§4–§6) and `docs/00-architecture.md` §4.

## Rules
- Input is **RGBA** (`CV_8UC4`). OpenCV.js uses RGBA order, **not BGR**.
- In the worker use `cv.matFromImageData(imageData)`. **Never `cv.imread`** there: it references DOM classes and throws.
- Pipeline order: `matFromImageData` → `cv.resize(..., cv.INTER_AREA)` to `maxSide` (default 200, max 400) →
  `cv.cvtColor(COLOR_RGBA2RGB)` → optional `COLOR_RGB2Lab` → `samples = new cv.Mat(rows*cols, 3, cv.CV_32F); samples.data32F.set(rgb.data)` → `cv.kmeans`.
  **`Mat.reshape` does not exist in OpenCV.js 4.13.0** (verified).
- `cv.kmeans(samples, K, labels, criteria, attempts, flags, centers)`:
  - samples **N×3 `CV_32F`**. Labels come back as **`CV_32S`** (`labels.data32S`). Centers are **K×3 `CV_32F`** (`centers.data32F`).
  - criteria: `new cv.TermCriteria(cv.TermCriteria_EPS + cv.TermCriteria_MAX_ITER, 20, 1.0)`.
    **`cv.TERM_CRITERIA_*` does not exist in the 4.13.0 build.** Assert the type is non-zero.
  - flags: `cv.KMEANS_PP_CENTERS` (k-means++). Return value is compactness (lower = tighter).
- Clamp `k` to 2–12 and `attempts` to 1–5.
- Copy results out (`Array.from(centers.data32F)`) **before** the next OpenCV call. Then delete every Mat (skill `wasm-memory-management`).
- Output contract (`docs/00-architecture.md` §5.3): `colors: [{ rgb:[r,g,b], hex:'#RRGGBB', share }]` sorted by `share` descending, plus `compactness`, `sampled` and `ms`.

## Lab centers back to RGB
8-bit Lab stores `L*255/100`, `a+128`, `b+128`. Convert a center with a 1×1 `CV_8UC3` Mat + `COLOR_Lab2RGB`
(round and clamp first), or keep the whole pipeline in float Lab and invert that. Be consistent (see `color-science`).

## Review checklist
- [ ] No `cv.imread` in worker code. No BGR assumptions.
- [ ] Samples are `CV_32F` and N×3. Labels are read via `data32S`, centers via `data32F`.
- [ ] TermCriteria uses `TermCriteria_*` constants, with the non-zero assertion.
- [ ] Known-answer fixture (4 flat colors, k=4) returns 4 centers within ±4 per channel.

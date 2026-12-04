# Example 02: extract dominant colors with cv.kmeans in a worker (no leaks)

**What good looks like:**
- RGBA `ImageData` goes in and `{ colors: [{ rgb, hex, share }], compactness, sampled, ms }` comes out, sorted by share.
- Samples are N×3 `CV_32F`, built with `new cv.Mat(n, 3, cv.CV_32F)` + `data32F.set(rgb.data)`, because **`Mat.reshape` does not exist in OpenCV.js 4.13.0** (found by running this example). `TermCriteria_EPS + TermCriteria_MAX_ITER` (asserted non-zero). `KMEANS_PP_CENTERS`.
- Every Mat is tracked and deleted in `finally`. Results are copied out of the Wasm heap before deleting.
- Optional Lab clustering, with centers converted back through a 1×1 Mat (8-bit Lab scaling).

The verify script draws an image with 4 flat colors covering 40 / 30 / 20 / 10 % and expects those exact colors and shares, in RGB and in Lab.
It then runs 40 more extractions and checks the Wasm heap does not grow.

Files: `extract-palette.js` (the pipeline), `cv.worker.js`, `index.html`, `verify.mjs`.
Docs: `../../docs/06-kmeans-and-termcriteria.md`, `../../docs/07-dominant-colors.md`, `../../docs/02-mat-and-delete.md`.

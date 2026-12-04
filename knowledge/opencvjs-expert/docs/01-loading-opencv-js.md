# Loading opencv.js and knowing when it is ready

**Sources**
- *Using OpenCV.js* (4.13.0): https://docs.opencv.org/4.13.0/d0/d84/tutorial_js_usage.html
  (doc source: https://github.com/opencv/opencv/blob/4.13.0/doc/js_tutorials/js_setup/js_usage/js_usage.markdown)
- *Using OpenCV.js In Node.js* (4.13.0): doc source https://github.com/opencv/opencv/blob/4.13.0/doc/js_tutorials/js_setup/js_nodejs/js_nodejs.markdown
- Tutorial loader `utils.js`: https://github.com/opencv/opencv/blob/4.13.0/doc/js_tutorials/js_assets/utils.js
- Prebuilt file: https://docs.opencv.org/4.13.0/opencv.js

> docs.opencv.org pages are generated from the Markdown sources linked above (same text). The rendered HTML shows automated
> clients a bot challenge, so these notes were taken from the sources at tag `4.13.0`.

## What the docs say
- Get the file: "download the prebuilt script from the online documentations at `https://docs.opencv.org/{VERSION_NUMBER}/opencv.js`",
  or from `opencv-{VERSION_NUMBER}-docs.zip` in a GitHub release.
- Synchronous: `<script src="opencv.js" type="text/javascript"></script>`
- Asynchronous: "You may want to load `opencv.js` asynchronously by `async` attribute in <script> tag. To be notified when
  `opencv.js` is ready, you can register a callback to `onload` attribute."
  `<script async src="opencv.js" onload="onOpenCvReady();" type="text/javascript"></script>`
- "Once `opencv.js` is ready, you can access OpenCV objects and functions through `cv` object. The promise-typed `cv` object
  should be unwrap with `await` operator." The tutorial guards this: `cv = (cv instanceof Promise) ? await cv : cv;`
- The complete example defines `var Module = { onRuntimeInitialized() { … 'OpenCV.js is ready.' } }` **before** the async script tag.
- Node.js tutorial: "by defining a global variable named 'Module', emscripten will call `Module.onRuntimeInitialized()` when the
  library is ready to use."
  ```js
  Module = { onRuntimeInitialized() { console.log(cv.getBuildInformation()) } }
  cv = require('./opencv.js')
  ```
- `utils.js` (official tutorial loader) handles three shapes: `cv.getBuildInformation` exists (already ready), `cv instanceof Promise`
  (await it), otherwise set `cv['onRuntimeInitialized']`.

## Verified on the real 4.13.0 file (our harness, Chromium 1.63.0, classic worker)
`self.Module = { onRuntimeInitialized }` + `importScripts('/vendor/opencv-4.13.0/opencv.js')` → ready in ~360 ms.
`cv instanceof Promise === false`, `typeof cv.then === 'function'` (old Emscripten thenable), `cv.TermCriteria_EPS === 2`,
`cv.TermCriteria_MAX_ITER === 1`, `cv.TERM_CRITERIA_EPS === undefined`. See `../examples/01-load-in-worker`.

## Rules for this project
- Load **only in the classic worker**. Set `self.Module` first, then `importScripts`. Never `await cv` or `resolve(cv)`, because the thenable can loop forever.
- Ready means `typeof cv.Mat === 'function'`. Post `cv-ready`. Use a 30 s timeout on the main side.

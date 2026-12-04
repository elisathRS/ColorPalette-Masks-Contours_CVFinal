# Example 01: file / drop → downscaled ImageData + thumbnail (Chromium)

What good looks like (`acquire.js`):
- One `fileToImageData(file)` for the picker and drag & drop. It validates the type and a 30 MB cap, and maps decode failures to a typed error.
- Decodes with `createImageBitmap(file, { imageOrientation: 'from-image' })`, then resizes with `resizeWidth/Height` and `resizeQuality: 'high'`
  to `maxSide` (200). The full-size bitmap is `close()`d in `finally`.
- Reads pixels from an `OffscreenCanvas` (`willReadFrequently`) as RGBA `ImageData`, ready to **transfer** to the engine.
- Makes a ≤256 px WebP thumbnail Blob for the library.
- The UI resets `input.value` and reports status in an `aria-live` region.

Run: `node verify.mjs`. Sources: MDN `createImageBitmap()`, `OffscreenCanvas`, `getImageData()`, *File drag and drop*.

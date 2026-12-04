# Decode, orient and downscale: `createImageBitmap`, `OffscreenCanvas`, `getImageData`

**Sources**
- MDN `createImageBitmap()`: https://developer.mozilla.org/en-US/docs/Web/API/Window/createImageBitmap
- MDN `OffscreenCanvas`: https://developer.mozilla.org/en-US/docs/Web/API/OffscreenCanvas
- MDN `CanvasRenderingContext2D.getImageData()`: https://developer.mozilla.org/en-US/docs/Web/API/CanvasRenderingContext2D/getImageData
- MDN `ImageData`: https://developer.mozilla.org/en-US/docs/Web/API/ImageData

## What MDN says
- `createImageBitmap(image, options)` resolves to an `ImageBitmap`. Options include `imageOrientation` (`from-image` = "Image oriented according to
  EXIF orientation metadata, if present (default)"), `resizeWidth`, `resizeHeight`, and `resizeQuality` (`pixelated`, `low` (default), `medium`, `high`).
- `OffscreenCanvas` "provides a canvas that can be rendered off screen" and is available in workers.
- `getImageData(sx, sy, sw, sh)` returns an `ImageData` whose `data` is a `Uint8ClampedArray` of RGBA bytes, row-major.
  Pass `{ willReadFrequently: true }` to `getContext('2d')` when you read pixels often.
- `ImageData.data.buffer` is an `ArrayBuffer` → transferable to the worker.

## Rules for this project
- Compute target size from the decoded size: `scale = min(1, maxSide / max(w, h))`, at least 1×1, then
  `createImageBitmap(file, { resizeWidth, resizeHeight, resizeQuality: 'high' })`. A 12 MP photo never reaches the canvas at full size.
- Draw onto an `OffscreenCanvas(w, h)` and `getImageData`, then **transfer** `imageData.data.buffer` to the engine.
- Always `bitmap.close()` after drawing to free the decoded image.
- Verified by running: `examples/01-file-to-imagedata` (a 3000×2000 PNG becomes ≤ 200 px with the colors preserved).

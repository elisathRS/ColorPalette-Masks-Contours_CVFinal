---
name: browser-image-acquisition
description: "Getting pixels into the app in the browser: file input and drag & drop, createImageBitmap, canvas downscale to maxSide, getImageData, webcam via getUserMedia (HTTPS, permission errors, timeout, stop tracks), thumbnail Blob with toBlob. Use when editing js/image/* or the upload/webcam views."
---

# Browser image acquisition (skill S7)

Sources: `docs/01-opencvjs-api-and-loading.md` §4.1, `docs/00-architecture.md` §4.2.

## Upload path (`js/image/load-file.js`, `prepare.js`)
1. Accept `image/*` only, up to 30 MB. Otherwise show the "Unsupported file" toast.
2. `const bmp = await createImageBitmap(file)`. The browser decodes the image, because OpenCV's imgcodecs is disabled.
3. Downscale so the long side is ≤ `maxSide` (default 200): draw to a canvas (or `OffscreenCanvas`), then `getImageData` → `ImageData` (RGBA).
4. `bmp.close()` when done.

## Webcam path (`js/image/webcam.js`)
- `navigator.mediaDevices.getUserMedia({ video: true, audio: false })`. This needs **HTTPS** (Netlify provides it).
- Errors: `NotAllowedError`, `NotFoundError`, `NotReadableError`, `OverconstrainedError`. Map each to a clear message.
- The promise may **never settle** if the user ignores the prompt. Use a 15 s timeout with the hint "Allow camera access in the address bar".
- Capture **one frame**: draw `<video>` to a canvas, run it through the same `prepare()`, then `stream.getTracks().forEach(t => t.stop())`.

## Thumbnail (`js/image/thumbnail.js`)
- About 160 px, `canvas.toBlob(cb, 'image/webp', 0.8)` (falling back to JPEG).
- Create it **before** opening any IndexedDB transaction (see `indexeddb-transactions-multitab`).

## Rules
- Never send full-resolution pixels to the worker. Never keep the original photo unless the user opts in.
- Pass `ImageData` to the engine via `cv-client.extract()`, which transfers `imageData.data.buffer`.

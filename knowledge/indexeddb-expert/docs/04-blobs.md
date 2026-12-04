# Storing images as Blobs

**Sources**
- MDN `Blob`: https://developer.mozilla.org/en-US/docs/Web/API/Blob
- MDN `HTMLCanvasElement.toBlob()`: https://developer.mozilla.org/en-US/docs/Web/API/HTMLCanvasElement/toBlob
- MDN *Structured clone algorithm* (supported types): https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Structured_clone_algorithm
- MDN *Using IndexedDB*: https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Using_IndexedDB

## What MDN says
- "The `Blob` interface represents a blob, which is a file-like object of **immutable, raw data**". `File` extends `Blob`.
- `Blob` and `File` are on the structured clone list → they can be stored in IndexedDB directly (no base64).
- `canvas.toBlob(callback, type, quality)` / `OffscreenCanvas.convertToBlob({ type, quality })` produce a compressed image Blob;
  `image/webp` and `image/jpeg` accept a `quality` 0–1.

## Rules for this project
- Thumbnails: ≤ 256 px long side, `image/webp` or `image/jpeg` at quality ~0.8 (≈ 20–60 KB). Store in `thumbnails` keyed by `paletteId`, not
  inside the palette record, so listing palettes stays light.
- Never store the original photo by default (privacy and quota). Never store `ImageData` or typed-array views on the Wasm heap.
- Display: `URL.createObjectURL(blob)` and **`URL.revokeObjectURL`** when the tile is removed.
- Create the Blob **before** opening the transaction (toBlob is async → TransactionInactiveError otherwise).
- Verified by running: `examples/01-open-migrate-save-list` stores a WebP Blob, reloads the page, and reads back a Blob of the same size and type.

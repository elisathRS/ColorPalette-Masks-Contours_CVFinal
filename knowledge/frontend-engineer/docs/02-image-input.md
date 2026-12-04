# Getting an image in: file input, drag & drop, paste

**Sources**
- MDN *File drag and drop*: https://developer.mozilla.org/en-US/docs/Web/API/HTML_Drag_and_Drop_API/File_drag_and_drop
- MDN `<input type="file">`: https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/input/file
- MDN `Blob`: https://developer.mozilla.org/en-US/docs/Web/API/Blob

## What MDN says
- Drop zone: "In order for the `drop` event to fire, the element must also cancel the `dragover` event". Call `e.preventDefault()` in both
  `dragover` and `drop`, or the browser navigates to the file.
- Read files from `e.dataTransfer.files` (or `items` with `kind === 'file'`). The MDN example also cancels `drop` on `window` when a file is dropped
  outside the zone, so the page isn't replaced.
- `<input type="file" accept="image/*">`: the `change` event gives `input.files`. `accept` is a hint, not validation.
- `File` extends `Blob` (immutable raw data), so you can pass it straight to `createImageBitmap()`.

## Rules for this project
- One function `acceptFile(file)` used by the picker, drop and paste. Validate `file.type.startsWith('image/')` and a size cap (e.g. 30 MB).
  Show a friendly error otherwise ("That file isn’t a photo. Choose a JPEG, PNG or WebP image." — copy from Wren's state inventory).
- Decoding can fail for valid-looking files (HEIC in Chrome, corrupt JPEG): catch `createImageBitmap` errors and map them to the same message.
- Reset `input.value = ''` after reading so choosing the same file again fires `change`.

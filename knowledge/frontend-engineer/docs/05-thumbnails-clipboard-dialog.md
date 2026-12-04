# Thumbnails, copy HEX, and dialogs

**Sources**
- MDN `HTMLCanvasElement.toBlob()`: https://developer.mozilla.org/en-US/docs/Web/API/HTMLCanvasElement/toBlob
- MDN `OffscreenCanvas.convertToBlob()`: https://developer.mozilla.org/en-US/docs/Web/API/OffscreenCanvas/convertToBlob
- MDN `Clipboard.writeText()`: https://developer.mozilla.org/en-US/docs/Web/API/Clipboard/writeText
- MDN `<dialog>`: https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/dialog

## What MDN says
- `toBlob`: "If the file format is not specified, or if the given format is not supported, then the data will be exported as `image/png`. Browsers
  are required to support `image/png`; many will support additional formats including `image/jpeg` and `image/webp`." → check `blob.type`.
- `writeText()` writes text to the clipboard and returns a Promise; **secure context only**; rejects with `NotAllowedError` "if writing to the clipboard
  is not allowed".
- `<dialog>`: "It is recommended to use the `.show()` or `.showModal()` method to render dialogs, rather than the `open` attribute." `showModal()`
  makes the rest of the page inert and supports Esc to close.

## Rules for this project
- Thumbnail: ≤ 256 px, `convertToBlob({ type: 'image/webp', quality: 0.8 })`. If `blob.type` comes back `image/png`, accept it (it's still valid).
- Copy HEX: `navigator.clipboard.writeText(hex)` → toast "Copied #E76F51". On rejection, select the HEX text instead and say "Press ⌘C / Ctrl+C".
- Confirmation and settings use `<dialog>` + `showModal()`; return focus to the trigger on close.

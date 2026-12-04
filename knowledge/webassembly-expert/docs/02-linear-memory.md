# Linear memory: `WebAssembly.Memory`, pages, growth and detached buffers

**Sources**
- MDN `WebAssembly.Memory`: https://developer.mozilla.org/en-US/docs/WebAssembly/Reference/JavaScript_interface/Memory
- MDN `Memory.prototype.grow()`: https://developer.mozilla.org/en-US/docs/WebAssembly/Reference/JavaScript_interface/Memory/grow
- MDN *Transferable objects*: https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Transferable_objects
- OpenCV link flags (tag 4.13.0): https://github.com/opencv/opencv/blob/4.13.0/modules/js/CMakeLists.txt

## What the sources say
- "The `WebAssembly.Memory` object is a resizable `ArrayBuffer` or `SharedArrayBuffer` that holds raw bytes of memory accessed by a
  `WebAssembly.Instance`. Both WebAssembly and JavaScript can create Memory objects."
- `grow()`: "Increases the size of the memory instance by a specified number of WebAssembly pages (**each one is 64KiB** in size).
  **Detaches the previous buffer.**"
- "WebAssembly memory is always in **little-endian** format … you should read and write multi-byte values in JavaScript using `DataView`."
- Construction: `new WebAssembly.Memory({ initial: 10, maximum: 100 })` → 640 KiB initially, up to 6.4 MiB.
- Shared memory: `{ shared: true }` gives a `SharedArrayBuffer` (needs cross-origin isolation to be usable across threads).
- Transferable objects: "Following a transfer, the original object is no longer usable … any attempt to read or write the object will throw".
  An `ArrayBuffer` transfer "is literally moved between contexts in a fast and efficient **zero-copy** operation".

## OpenCV.js facts
- 4.13.0 is linked with `-s TOTAL_MEMORY=128MB -s WASM_MEM_MAX=1GB -s ALLOW_MEMORY_GROWTH=1`.
- Every `cv.Mat` allocates inside that linear memory with C++ `malloc`; the JS GC never sees it → **`delete()` every Mat in `finally`**.
- `mat.data`, `mat.data32F`, `cv.HEAPU8` are **views on `memory.buffer`**. After a growth the old buffer is detached: a saved view has
  `byteLength === 0` and reads `undefined`. Copy results out (`Array.from`, `.slice()`) before calling OpenCV again.
- Never put a heap view's `.buffer` in a `postMessage` transfer list: that would try to transfer the whole Wasm heap.

## Verified by running
- `examples/01-memory-grow-node`: `grow(1)` returns the old page count, the old `ArrayBuffer` has `byteLength 0`, a new view sees the data the
  module wrote. Also shows little-endian reads with `DataView`.
- `knowledge/opencvjs-expert/examples/02-dominant-colors-worker`: the OpenCV heap stays at 134,217,728 bytes over 40 extractions when every
  Mat is deleted.

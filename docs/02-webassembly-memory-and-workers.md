# 02 · WebAssembly, `cv.Mat` memory, and Web Workers

> Scope: why OpenCV.js is fast, why every `cv.Mat` must be `delete()`d, and how to run the heavy
> work in a Web Worker so the page never freezes.

## 1. Why WebAssembly makes OpenCV.js fast

From webassembly.org and MDN:

- "WebAssembly (abbreviated Wasm) is a **binary instruction format for a stack-based virtual
  machine**", designed as "a portable compilation target for programming languages".
- "The Wasm stack machine is designed to be encoded in a **size- and load-time-efficient binary
  format**. WebAssembly aims to execute at **native speed** by taking advantage of common hardware
  capabilities."
- "WebAssembly describes a memory-safe, **sandboxed** execution environment … When embedded in
  the web, WebAssembly will enforce the **same-origin and permissions security policies** of the browser."
- MDN: Wasm "brings near-native performance to the web. It serves as a compilation target for
  languages like C/C++ … WebAssembly is designed to complement and run alongside JavaScript."
- Key concepts (MDN *Concepts*), reflected 1:1 in the JS API:
  - **Module**: "a WebAssembly binary that has been compiled by the browser into executable
    machine code". It is stateless and can be shared with workers via `postMessage()`.
  - **Memory**: "a growable buffer that contains the linear array of bytes read and written by
    WebAssembly's low-level memory access instructions."
  - **Table**: references such as function pointers. **Instance**: a Module plus its state.

What this means for us: OpenCV's C++ (k-means, color conversion, resize) was compiled ahead of
time by Emscripten into Wasm. The browser compiles that binary to machine code, and the inner loops
over pixels run as typed, compiled code. A JS loop would be dynamically typed and JIT-dependent.
The JS layer (embind) is a thin wrapper that marshals arguments.

Loading notes:
- `WebAssembly.instantiateStreaming(fetch(url))` compiles while downloading. MDN: "If the response
  has an incorrect MIME type (instead of `application/wasm`), the promise rejects with a TypeError."
  → relevant only if we serve a **separate** `.wasm` file (non-single-file build).
- The hosted 4.13.0 `opencv.js` embeds the wasm as base64 (`SINGLE_FILE=1`). It decodes about
  8 MB of wasm from a ~10.7 MB base64 string at startup, which costs some extra parse time and
  memory compared with streaming. The browser compiles it **once per realm**, so the main thread
  and the worker would each pay that cost. **Load OpenCV in the worker only.**

## 2. Wasm linear memory and why `cv.Mat` must be deleted

### 2.1 The memory model

- MDN: "The `WebAssembly.Memory` object is a resizable `ArrayBuffer` or `SharedArrayBuffer` that
  holds raw bytes of memory accessed by a WebAssembly.Instance."
- `Memory.prototype.grow()` "increases the size of the memory instance by a specified number of
  WebAssembly pages (each one is **64KiB** in size). **Detaches the previous buffer.**"
- OpenCV.js link flags at tag 4.13.0 (`modules/js/CMakeLists.txt`):
  `-s TOTAL_MEMORY=128MB -s WASM_MEM_MAX=1GB -s ALLOW_MEMORY_GROWTH=1`, `MODULARIZE=1`,
  `EXPORT_NAME='cv'`. The heap starts at 128 MB and can grow to a **1 GB ceiling**.

### 2.2 Why `delete()` is mandatory

- *Using OpenCV.js*: "You have to call delete method of cv.Mat to free memory allocated in
  **Emscripten's heap**." The *Basic Operations* tutorial repeats it for `cv.Mat`, `cv.MatVector`
  and any Mat obtained from a MatVector (`matVec.get(0)`).
- A `cv.Mat` in JS is a small handle object. The pixels live in the Wasm linear memory and are
  allocated by C++ `malloc`. **The JS garbage collector does not know about that memory**, so
  dropping the JS reference frees nothing. Every leaked Mat permanently shrinks the 1 GB budget.
  A 12 MP RGBA photo is ≈ 48 MB; its RGB and float32 copies are ≈ 36 MB and ≈ 144 MB. A few leaked
  runs exhaust the heap and you get an abort ("Cannot enlarge memory", "Out of memory")
  or a worker that stops responding.
- Things that need `delete()`: `cv.Mat` (including results of `reshape`, `clone`, `roi`),
  `cv.MatVector`, and Mats from `MatVector.get()`. `cv.Size`, `cv.Scalar`, `cv.Point` and the JS
  `cv.TermCriteria` are plain value objects.
- 4.13.0 adds `cv.Mat.prototype[Symbol.dispose] = cv.Mat.prototype.delete` when the JS engine
  supports `Symbol.dispose`. So `using m = new cv.Mat()` works where the `using` declaration
  syntax is supported. **Don't rely on it**; use `try { … } finally { m.delete() }` (pattern in
  [01](01-opencvjs-api-and-loading.md) §5).

### 2.3 Stale views after heap growth

`mat.data`, `mat.data32F` and similar are typed-array **views into the Wasm heap**. When the heap
grows, the old `ArrayBuffer` is detached (MDN above). A view you saved earlier then reads as
empty or throws. Rules:
- Read `mat.data*` **right after** the call that produced it, and copy what you need
  (`Array.from(...)` or `.slice()`) before calling OpenCV again.
- Never send a heap view across `postMessage` with its buffer in the transfer list. That would try
  to transfer (detach) the whole Wasm heap. Copy first: `new Float32Array(centers.data32F)`.

### 2.4 Detecting leaks

- Wrap every allocation in a tracker (`track(m)`) and delete in `finally`.
- In dev builds, after each job, compare `cv.HEAP8?.length` (or `performance.memory` in Chrome)
  across 20 runs. It should plateau, not climb.
- Chrome: Task Manager (Shift+Esc) shows the page's memory. DevTools → Memory → heap snapshots
  show the JS side. **Wasm heap growth appears as a growing ArrayBuffer**, not as many small JS
  objects (see [05](05-troubleshooting-hangs-devtools.md)).

## 3. Web Workers: keep the UI thread free

### 3.1 Facts from MDN *Using Web Workers*

- Workers run script on a background thread. "You can't directly manipulate the DOM from inside a
  worker", but many APIs are available, "including WebSockets, and data storage mechanisms like
  **IndexedDB**".
- Messages: `worker.postMessage(data)` and `onmessage`. "The data is **copied** rather than shared"
  (structured clone), unless you **transfer** it.
- `importScripts()` in classic workers: "The browser loads each listed script and executes it
  … If the script can't be loaded, `NETWORK_ERROR` is thrown". Loading is synchronous and scripts
  execute in the order given.
- `myWorker.terminate()`: "The worker thread is **killed immediately**." This is the escape hatch
  for a hung k-means. It also frees the worker's entire Wasm heap.
- Errors: "When a runtime error occurs in the worker, its `onerror` event handler is called. It
  receives an event named `error` which implements the `ErrorEvent` interface."
- Sub-workers and worker scripts must be **same-origin**.

### 3.2 Transferable objects (MDN)

- "Transferable objects are transferred from one context to another with a **zero-copy**
  operation … Following a transfer, the original object is no longer usable."
- Transferable types include `ArrayBuffer`, `ImageBitmap`, `OffscreenCanvas`, `MessagePort`,
  `VideoFrame`, `ReadableStream`, and others.

### 3.3 Architecture for this app

```
main thread (UI)                              cv.worker.js (classic worker)
────────────────                              ───────────────────────────────
file input / webcam frame                     self.Module = { onRuntimeInitialized → post 'cv-ready' }
  → createImageBitmap(file)                   importScripts('/vendor/opencv-4.13.0/opencv.js')
  → (optional) downscale on OffscreenCanvas
  → ImageData                                 onmessage {type:'extract', id, width, height, buffer, k, opts}
  postMessage(msg, [imageData.data.buffer]) ─▶   imageData = new ImageData(new Uint8ClampedArray(buffer), w, h)
                                                 result = extractPalette(imageData, k, opts)   // try/finally delete
  ◀───────────────────────────────────────────  postMessage({type:'result', id, colors, compactness, ms})
render swatches, save to IndexedDB               on exception: postMessage({type:'error', id, message})
```

Main-thread controller with a watchdog:

```js
class CvClient {
  constructor(url = '/cv.worker.js') { this.url = url; this.pending = new Map(); this.spawn(); }
  spawn() {
    this.ready = new Promise((resolve, reject) => {
      this.w = new Worker(this.url);                         // classic worker
      const t = setTimeout(() => reject(new Error('OpenCV load timeout')), 30000);
      this.w.onmessage = ({ data }) => {
        if (data.type === 'cv-ready') { clearTimeout(t); resolve(); return; }   // resolve() with NO value
        if (data.type === 'cv-error') { clearTimeout(t); reject(new Error(data.message)); return; }
        const p = this.pending.get(data.id); if (!p) return;
        this.pending.delete(data.id); clearTimeout(p.timer);
        data.type === 'result' ? p.resolve(data) : p.reject(new Error(data.message));
      };
      this.w.onerror = (e) => { clearTimeout(t); reject(new Error(e.message)); this.failAll(e.message); };
    });
  }
  async extract(imageData, k, opts, timeoutMs = 20000) {
    await this.ready;
    const id = crypto.randomUUID();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {                       // watchdog: worker stuck → kill & respawn
        this.pending.delete(id); this.w.terminate(); this.failAll('restarted'); this.spawn();
        reject(new Error('Palette extraction timed out'));
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      const { width, height, data } = imageData;
      this.w.postMessage({ type: 'extract', id, width, height, buffer: data.buffer, k, opts }, [data.buffer]);
    });
  }
  failAll(msg) { for (const [id, p] of this.pending) { clearTimeout(p.timer); p.reject(new Error(msg)); } this.pending.clear(); }
}
```

Guidelines:
- **One long-lived worker.** OpenCV init costs a lot (8 MB wasm), so keep it warm. Only
  `terminate()` and respawn on timeout or crash.
- **Decode and downscale on the main thread** with `createImageBitmap(file, { resizeWidth, resizeQuality:'high' })`
  or a canvas, or in the worker via `OffscreenCanvas`. Then transfer only a ~200–400 px
  `ImageData`. This keeps the transfer and the Wasm heap small. A 12 MP image never enters OpenCV.
- **In the worker use `cv.matFromImageData`**, not `cv.imread` (it references DOM classes; see 01 §4.1).
- **Serialize jobs** (one at a time). If the user picks a new photo, drop stale results by `id`.
- **The worker can write to IndexedDB itself**, but keeping all DB writes on the main thread
  (one connection, one `onversionchange` handler) is simpler. See [03](03-indexeddb-storage.md).
- `navigator.storage.persist()` is **not available in workers** (MDN). Call it from the page.
- **Threads/SIMD builds** (`--threads`, `--simd`) need `SharedArrayBuffer`. MDN: "To use shared
  memory your document must be in a secure context and **cross-origin isolated**" (check
  `crossOriginIsolated`). That requires `Cross-Origin-Opener-Policy: same-origin` +
  `Cross-Origin-Embedder-Policy: require-corp` headers. The hosted 4.13.0 build is
  `USE_PTHREADS=0`, so **we don't need COOP/COEP**. Leave them off unless we switch to a
  threaded build (they can break cross-origin images and embeds).

## Sources

- https://webassembly.org/
- MDN: WebAssembly (overview), *WebAssembly concepts*, *Loading and running WebAssembly code*,
  `WebAssembly.instantiateStreaming()`, `WebAssembly.Memory`, *Using Web Workers*,
  *Transferable objects*, `SharedArrayBuffer` (security requirements), `StorageManager.persist()`.
- OpenCV 4.13.0 *Using OpenCV.js*, *Basic Operations on Images*, `modules/js/CMakeLists.txt`, hosted `opencv.js`.

---
name: wasm-memory-management
description: "Memory discipline for OpenCV.js on WebAssembly: deleting every cv.Mat/MatVector, the 128 MB→1 GB Wasm heap, detached typed-array views after heap growth, and leak detection. Use whenever code allocates cv.Mat or reads mat.data*, and in code review of worker code."
---

# Wasm memory management (skill S3)

Source of truth: `docs/02-webassembly-memory-and-workers.md` §2.

## Why
`cv.Mat` pixels live in the Wasm linear memory (Emscripten heap), which the JS garbage collector never frees.
The 4.13.0 link flags are `TOTAL_MEMORY=128MB`, `WASM_MEM_MAX=1GB` and `ALLOW_MEMORY_GROWTH=1`. Leaks add up until the heap aborts.

## Rules
- Every `new cv.Mat`, `cv.matFromImageData`, `mat.reshape`, `mat.clone`, `mat.roi`, `new cv.MatVector` and `vec.get(i)` must be deleted.
- Use the tracker pattern:
  ```js
  const mats = []; const track = (m) => (mats.push(m), m);
  try { /* … track(new cv.Mat()) … */ } finally { for (const m of mats) if (!m.isDeleted()) m.delete(); }
  ```
- Don't rely on `using` / `Symbol.dispose` (present in 4.13.0, but engine support varies).
- `cv.Size`, `cv.Scalar`, `cv.Point` and the JS `cv.TermCriteria` are value objects and don't need deleting.
- **Stale views:** `mat.data*` are views into the heap, and heap growth detaches the old buffer. Read and copy
  (`Array.from`, `new Float32Array(view)`) right after the producing call.
- **Never** put a heap view's `.buffer` in a `postMessage` transfer list. That would detach the whole Wasm heap. Copy first.
- On `OOM` (abort or "Cannot enlarge memory") the worker is unusable. Post `error{code:'OOM'}`. The client terminates and respawns it.

## Leak test
Run 50 extractions and record `cv.HEAP8.length` (worker `info`/`pong`). It must plateau (± one growth step), not climb.

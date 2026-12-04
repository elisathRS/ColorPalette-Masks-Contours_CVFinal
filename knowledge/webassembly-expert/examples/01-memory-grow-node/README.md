# Example 01: Module, Instance and memory growth (Node, no toolchain)

What good looks like:
- Builds a valid Wasm module byte by byte (`tiny-wasm.mjs`, matching the `.wat` in its header comment) and checks it with
  `WebAssembly.validate`.
- Separates **compile** (stateless `WebAssembly.Module`, shareable) from **instantiate** (module + memory).
- Proves the rule we rely on for OpenCV.js: **`memory.grow()` detaches the previous buffer**, so a typed-array view saved before the growth
  (like a saved `mat.data32F` or `cv.HEAPU8`) becomes empty. Always take a fresh view and copy results out right away.

Run: `node verify.mjs` (Node 18+). Sources: MDN `WebAssembly.Memory` / `grow()`, `WebAssembly.Module`, *Understanding the text format*.

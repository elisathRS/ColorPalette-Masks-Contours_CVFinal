---
name: wasm-performance-profiling
description: "Performance of the OpenCV.js/Wasm engine in the browser: load cost of the 10.96 MB single-file build, downscale budgets, k-means cost, long tasks, and profiling with Chrome Performance/Memory panels. Use when setting budgets, investigating slowness, or reviewing changes that affect image size, k, or attempts."
---

# Wasm/JS performance profiling (skill S5)

Sources: `docs/01-opencvjs-api-and-loading.md` §6, `docs/02-webassembly-memory-and-workers.md`, `docs/00-architecture.md` §4.2.

## Facts
- The build is single-threaded, has no SIMD, and has `Parallel framework: none`. Threads won't help. **Fewer pixels will.**
- k-means cost ≈ N × K × iterations × attempts. At 200 px long side, N is about 30–40 k, versus 12 M for a 12 MP photo.
- Startup decodes about 10.7 MB of base64 into 8 MB of wasm and compiles it. Do this once, in the worker only, and keep the worker warm.

## Budgets (targets; measure on a mid-range laptop)
| Step | Target |
|---|---|
| decode + downscale (main) | < 300 ms |
| worker pipeline + kmeans (k=6, attempts=3, 200 px) | < 1 s |
| main-thread long tasks during extraction | none > 200 ms |
| save transaction | < 50 ms |

## How to measure
- Worker reports `ms` in every `result`. Log it with `maxSide`, `k` and `attempts`.
- Chrome DevTools → Performance: record an extraction. The main thread should be idle while the worker runs.
- Memory: Task Manager (Shift+Esc), Memory panel heap snapshots (Comparison view), and `heapBytes` from `pong`/`info`.
- Before proposing a threaded/SIMD build, note that it needs COOP/COEP cross-origin isolation. Coordinate with `netlify-static-deploy`.

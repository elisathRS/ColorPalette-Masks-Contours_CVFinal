# Performance budgets: long tasks, memory, DevTools

**Sources**
- MDN `PerformanceLongTaskTiming`: https://developer.mozilla.org/en-US/docs/Web/API/PerformanceLongTaskTiming
- Chrome DevTools *Fix memory problems*: https://developer.chrome.com/docs/devtools/memory-problems
- Chrome DevTools *Record heap snapshots*: https://developer.chrome.com/docs/devtools/memory-problems/heap-snapshots

## What the sources say
- MDN: "A long task is any uninterrupted period where the main UI thread is busy for **50ms or longer**." They cause delayed TTI, "High/variable input
  latency" and "Janky animations and scrolling". Observe with `new PerformanceObserver(cb).observe({ type: 'longtask', buffered: true })`.
- DevTools memory: "Find out how much memory your page is using with the Chrome **Task Manager**" (Shift+Esc; enable the *JavaScript memory* column).
  "Memory footprint" is OS memory (DOM nodes); "JavaScript Memory" is the JS heap.
- Heap snapshots: the **Comparison** view shows "Differences between two snapshots … before and after an operation. Confirm the presence and cause
  of a memory leak".
- Wasm memory appears as one big `ArrayBuffer` (the linear memory), not as many objects (docs/02).

## Budgets we enforce
| Budget | How we test it |
|---|---|
| No main-thread long task ≥ 50 ms during extraction (the work is in the worker) | longtask observer around an extraction (`examples/02-longtask-budget`) |
| Wasm heap flat over 50 extractions | `info` → `heapBytes` before/after (see `knowledge/opencvjs-expert/examples/02`) |
| OpenCV ready < 5 s on a laptop (cached) | time from spawn to `cv-ready` |
| Extraction (200 px, k=6, attempts=3) < 1 s | `result.ms` |

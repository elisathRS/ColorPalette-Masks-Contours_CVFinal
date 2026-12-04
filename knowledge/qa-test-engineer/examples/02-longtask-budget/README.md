# Example 02: long-task budget: prove the main thread stays free (Chromium)

What good looks like:
- A `PerformanceObserver({ type: 'longtask', buffered: true })` records every main-thread task ≥ 50 ms (MDN's definition of a long task).
- The test runs the same 400 ms "k-means" twice: in a worker (**0 long tasks**, budget met) and on the main thread (**one ~400 ms long task**),
  which shows the check actually catches violations.
- In the real suite, run the observer around a full extraction and fail on any long task ≥ 50 ms after the photo is decoded.

Run: `node verify.mjs`. Sources: MDN `PerformanceLongTaskTiming`, `PerformanceObserver`.

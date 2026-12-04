// Simulates a 400 ms synchronous cv.kmeans in the worker.
onmessage = () => { const end = performance.now() + 400; let x = 0; while (performance.now() < end) x++; postMessage({ type: 'result', x }); };

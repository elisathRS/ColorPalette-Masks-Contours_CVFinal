// Stand-in for cv.worker.js with the same protocol. 'hang' simulates a synchronous cv.kmeans that never returns.
const V = 1;
setTimeout(() => postMessage({ v: V, type: 'cv-ready', opencv: 'fake', loadMs: 5 }), 10);
onmessage = ({ data }) => {
  if (data.v !== V) return postMessage({ v: V, type: 'error', id: data.id, code: 'PROTOCOL', message: 'bad version' });
  if (data.type === 'ping') return postMessage({ v: V, type: 'pong', id: data.id, heapBytes: 0 });
  if (data.type === 'extract') {
    const px = new Uint8ClampedArray(data.buffer);                     // ownership arrived with the transfer
    if (px.length !== data.width * data.height * 4) return postMessage({ v: V, type: 'error', id: data.id, code: 'BAD_INPUT', message: 'size mismatch' });
    if (data.params.hang) { for (;;) {} }                              // blocks the worker thread forever (like a stuck kmeans)
    let r = 0, g = 0, b = 0; const n = px.length / 4;
    for (let i = 0; i < px.length; i += 4) { r += px[i]; g += px[i + 1]; b += px[i + 2]; }
    const rgb = [r, g, b].map(c => Math.round(c / n));
    const hex = '#' + rgb.map(c => c.toString(16).padStart(2, '0')).join('').toUpperCase();
    postMessage({ v: V, type: 'result', id: data.id, colors: [{ rgb, hex, share: 1 }], sampled: n, ms: 0, compactness: 0 });
  }
};

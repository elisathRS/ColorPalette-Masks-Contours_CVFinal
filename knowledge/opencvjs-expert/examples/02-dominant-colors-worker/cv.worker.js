self.Module = { onRuntimeInitialized() { self.postMessage({ v: 1, type: 'cv-ready' }); } };
importScripts('/vendor/opencv-4.13.0/opencv.js', '/extract-palette.js');
self.onmessage = ({ data }) => {
  if (data.type === 'extract') {
    try {
      const img = new ImageData(new Uint8ClampedArray(data.buffer), data.width, data.height);
      self.postMessage({ v: 1, type: 'result', id: data.id, ...extractPalette(img, data.params) });
    } catch (e) { self.postMessage({ v: 1, type: 'error', id: data.id, code: 'KMEANS_FAILED', message: String(e) }); }
  } else if (data.type === 'info') {
    self.postMessage({ v: 1, type: 'info', id: data.id, heapBytes: cv.HEAPU8 ? cv.HEAPU8.length : -1 });
  }
};

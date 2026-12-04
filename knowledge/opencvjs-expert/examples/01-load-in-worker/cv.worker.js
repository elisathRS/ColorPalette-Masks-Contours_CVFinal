// Classic worker. Pattern from "Using OpenCV.js" / "Using OpenCV.js In Node.js": define Module BEFORE loading.
const t0 = performance.now();
self.Module = {
  onRuntimeInitialized() {
    // Never `await cv` / resolve(cv): in 4.13.0 cv is an Emscripten thenable whose then() returns itself.
    self.postMessage({
      v: 1, type: 'cv-ready', opencv: '4.13.0', loadMs: Math.round(performance.now() - t0),
      probe: {
        matIsFunction: typeof cv.Mat === 'function',
        kmeansIsFunction: typeof cv.kmeans === 'function',
        cvIsPromise: cv instanceof Promise,
        cvHasThen: typeof cv.then === 'function',
        TermCriteria_EPS: cv.TermCriteria_EPS,
        TermCriteria_MAX_ITER: cv.TermCriteria_MAX_ITER,
        TermCriteria_COUNT: cv.TermCriteria_COUNT,
        TERM_CRITERIA_EPS: String(cv.TERM_CRITERIA_EPS),
        KMEANS_PP_CENTERS: cv.KMEANS_PP_CENTERS,
        version: cv.getBuildInformation().match(/Version control:\s*(\S+)/)?.[1],
      },
    });
  },
};
try {
  importScripts('/vendor/opencv-4.13.0/opencv.js');
} catch (e) {
  self.postMessage({ v: 1, type: 'cv-error', message: String(e) });
}

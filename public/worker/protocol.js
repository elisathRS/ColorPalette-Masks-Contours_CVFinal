// public/worker/protocol.js: worker message protocol v2 (classic script, loaded by cv.worker.js via importScripts).
// Owner: Forge. Canonical spec: docs/00-architecture.md §5.
// MUST stay identical to public/js/compute/protocol.js: the object literal between the BEGIN/END markers is
// byte-for-byte the same in both files (a parity test compares them). Any change = edit both + 00 §5; a wire change bumps VERSION.
self.PROTOCOL = Object.freeze({
// BEGIN PROTOCOL
  // v2 (2026-12): extract params gain optional regions/regionMinShare; result gains width/height/labelMap/regions when asked.
  VERSION: 2,
  OPENCV_VERSION: '4.13.0',
  REQ: Object.freeze({ EXTRACT: 'extract', PING: 'ping', INFO: 'info' }),
  RES: Object.freeze({
    CV_READY: 'cv-ready', CV_ERROR: 'cv-error', PROGRESS: 'progress', RESULT: 'result',
    ERROR: 'error', PONG: 'pong', INFO: 'info',
  }),
  ERR: Object.freeze({
    NOT_READY: 'NOT_READY', BAD_INPUT: 'BAD_INPUT', KMEANS_FAILED: 'KMEANS_FAILED', OOM: 'OOM', PROTOCOL: 'PROTOCOL',
  }),
  CLIENT_ERR: Object.freeze({
    TIMEOUT: 'TIMEOUT', LOAD_TIMEOUT: 'LOAD_TIMEOUT', LOAD_FAILED: 'LOAD_FAILED', WORKER_CRASHED: 'WORKER_CRASHED',
    RESTARTED: 'RESTARTED', DISPOSED: 'DISPOSED',
  }),
  STAGES: Object.freeze(['received', 'preprocessed', 'clustering', 'done']),
  COLOR_SPACES: Object.freeze(['lab', 'rgb']),
  TIMEOUTS: Object.freeze({ READY_MS: 30000, EXTRACT_MS: 20000, PING_MS: 2000 }),
  // "Where this color appears" (00 §5.2/5.3). labelMap byte = index into colors, NO_LABEL = pixel below alphaThreshold.
  // MAX_POINTS counts (x,y) pairs: points.length <= 2 * MAX_POINTS.
  REGIONS: Object.freeze({ MIN_SHARE: 0.005, MAX_PER_COLOR: 12, MAX_POINTS: 200, NO_LABEL: 255 }),
// END PROTOCOL
});

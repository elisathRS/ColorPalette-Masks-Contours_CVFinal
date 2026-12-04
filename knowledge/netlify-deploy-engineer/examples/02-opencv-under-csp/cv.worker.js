// Classic worker: report CSP violations seen inside the worker, then load opencv.js the safe way.
self.addEventListener('securitypolicyviolation', (e) => postMessage({ type: 'csp-violation', directive: e.violatedDirective, blocked: e.blockedURI }));
self.Module = { onRuntimeInitialized() { postMessage({ type: 'cv-ready', version: (cv.getBuildInformation().match(/Version control:\s*(\S+)/) || [])[1] }); } };
try { importScripts('/vendor/opencv-4.13.0/opencv.js'); }
catch (e) { postMessage({ type: 'cv-error', message: String(e && e.message || e) }); }

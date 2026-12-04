// js/image/camera.js: open camera with a deadline, grab ONE frame as ImageData, always stop the tracks.
export class CameraError extends Error { constructor(code, message) { super(message); this.code = code; } }
const MESSAGES = {
  NotAllowedError: ['DENIED', 'Camera access is off. Turn it on in your browser’s site settings, or choose a photo instead.'],
  NotFoundError: ['NO_CAMERA', 'No camera was found. Choose a photo instead.'],
  NotReadableError: ['IN_USE', 'The camera is being used by another app.'],
  OverconstrainedError: ['NO_CAMERA', 'No camera matches the requested settings.'],
  SecurityError: ['INSECURE', 'The camera only works on a secure (https) page.'],
  NotSupportedError: ['UNSUPPORTED', 'This browser can’t use the camera here. Choose a photo instead.'],
};

export async function openCamera(video, { timeoutMs = 20000 } = {}) {
  if (!navigator.mediaDevices?.getUserMedia) throw new CameraError('INSECURE', MESSAGES.SecurityError[1]);
  let timer;
  const deadline = new Promise((_, rej) => { timer = setTimeout(() => rej(new CameraError('PERMISSION_TIMEOUT', 'The camera didn’t respond.')), timeoutMs); });
  let stream;
  try {
    stream = await Promise.race([navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } }, audio: false }), deadline]);
  } catch (e) {
    if (e instanceof CameraError) throw e;
    const [code, msg] = MESSAGES[e.name] ?? ['UNKNOWN', 'The camera could not be started.'];
    console.warn('getUserMedia failed:', e.name, e.message);
    throw new CameraError(code, msg);
  } finally { clearTimeout(timer); }
  video.srcObject = stream; video.muted = true; video.playsInline = true;
  await video.play();
  return stream;
}

export function stopCamera(stream, video) {
  for (const t of stream?.getTracks() ?? []) t.stop();     // camera light goes off
  if (video) video.srcObject = null;
}

export async function captureFrame(video, stream, { maxSide = 200 } = {}) {
  try {
    if (video.readyState < 2) await new Promise(r => video.addEventListener('loadeddata', r, { once: true }));
    const w = video.videoWidth, h = video.videoHeight, s = Math.min(1, maxSide / Math.max(w, h));
    const c = new OffscreenCanvas(Math.max(1, Math.round(w * s)), Math.max(1, Math.round(h * s)));
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(video, 0, 0, c.width, c.height);
    return { imageData: g.getImageData(0, 0, c.width, c.height), source: { width: w, height: h } };
  } finally { stopCamera(stream, video); }                   // one frame only: never leave the camera running
}

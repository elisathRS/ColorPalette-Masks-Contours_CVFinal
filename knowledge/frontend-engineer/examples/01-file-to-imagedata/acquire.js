// js/image/acquire.js: File/Blob → downscaled ImageData (+ thumbnail Blob). Main thread or worker.
export const MAX_FILE_BYTES = 30 * 1024 * 1024;

export class ImageInputError extends Error { constructor(code, message) { super(message); this.code = code; } }

export function targetSize(w, h, maxSide) {
  const s = Math.min(1, maxSide / Math.max(w, h));
  return { width: Math.max(1, Math.round(w * s)), height: Math.max(1, Math.round(h * s)) };
}

export async function fileToImageData(file, { maxSide = 200, thumbSide = 256 } = {}) {
  if (!file || !(file instanceof Blob)) throw new ImageInputError('NO_FILE', 'No file selected');
  if (file.type && !file.type.startsWith('image/')) throw new ImageInputError('NOT_IMAGE', 'That file isn’t a photo. Choose a JPEG, PNG or WebP image.');
  if (file.size > MAX_FILE_BYTES) throw new ImageInputError('TOO_BIG', 'That image is larger than 30 MB');
  let full;
  try { full = await createImageBitmap(file, { imageOrientation: 'from-image' }); }      // decode once to learn the size (EXIF-oriented)
  catch { throw new ImageInputError('DECODE_FAILED', 'Can’t read this photo. Try a JPEG, PNG or WebP image.'); }
  const source = { width: full.width, height: full.height };
  const t = targetSize(full.width, full.height, maxSide), th = targetSize(full.width, full.height, thumbSide);
  try {
    const small = await createImageBitmap(full, { resizeWidth: t.width, resizeHeight: t.height, resizeQuality: 'high' });
    const thumbBmp = await createImageBitmap(full, { resizeWidth: th.width, resizeHeight: th.height, resizeQuality: 'high' });
    const c = new OffscreenCanvas(t.width, t.height), g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(small, 0, 0); small.close();
    const imageData = g.getImageData(0, 0, t.width, t.height);
    const tc = new OffscreenCanvas(th.width, th.height); tc.getContext('2d').drawImage(thumbBmp, 0, 0); thumbBmp.close();
    const thumbnail = await tc.convertToBlob({ type: 'image/webp', quality: 0.8 });
    return { imageData, thumbnail, source };
  } finally { full.close(); }                                                              // free the full-size decode
}

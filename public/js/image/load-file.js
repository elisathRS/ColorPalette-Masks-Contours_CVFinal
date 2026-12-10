// Validate and decode a user-chosen file. The browser decodes the image (OpenCV's imgcodecs is disabled).
import { LIMITS } from '../app/config.js';

/** -> null when OK, else 'not-image' | 'too-large' (ux-spec: unsupported-file). */
export function validateFile(file) {
  if (!file || typeof file.type !== 'string' || !file.type.startsWith('image/')) return 'not-image';
  if (file.size > LIMITS.maxFileBytes) return 'too-large';
  return null;
}

// Same orientation rule as the displayed <img> (CSS image-orientation: from-image), so the overlay cannot land sideways.
export const ORIENT = Object.freeze({ imageOrientation: 'from-image' });

/** Decode to an ImageBitmap (EXIF orientation applied by default). The caller closes it. Wrap in withTimeout. */
export function decodeFile(file) {
  return createImageBitmap(file, ORIENT);
}

/** Dimensions of the decoded (EXIF-oriented) image. Decoding is off the main thread; the bitmap is closed at once. */
export async function probeSize(file) {
  const bmp = await createImageBitmap(file, ORIENT);
  const size = { width: bmp.width, height: bmp.height };
  bmp.close();
  return size;
}

/** First image file from a drop or paste DataTransfer, or null. */
export function firstImageFile(dt) {
  if (!dt) return null;
  const files = [...(dt.files || [])];
  return files.find((f) => f.type.startsWith('image/')) || files[0] || null;
}

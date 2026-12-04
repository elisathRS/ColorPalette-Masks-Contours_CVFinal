# Example 03: webcam: one frame, then stop (Chromium fake camera)

What good looks like (`camera.js`):
- `openCamera` asks only on user action, races `getUserMedia` against a deadline (MDN: the promise may never settle), and maps
  `NotAllowedError/NotFoundError/NotReadableError/OverconstrainedError/SecurityError` to codes and plain-language copy.
- `captureFrame` waits for `loadeddata`, draws one frame at ≤ 200 px, and **stops every track in `finally`**, so the camera light goes off
  even if drawing fails.
- The test runs on full Chromium (`channel: 'chromium'`; the headless shell answers `NotSupportedError`) with `--use-fake-device-for-media-stream` (a synthetic camera; it honors `width: { ideal: 1280 }` → 1280×720), with permission granted in one context and denied in another.

Run: `node verify.mjs`. Sources: MDN `getUserMedia()`, `MediaStreamTrack.stop()`.

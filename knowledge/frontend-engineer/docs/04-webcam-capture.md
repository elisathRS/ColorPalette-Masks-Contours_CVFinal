# Webcam: one frame with `getUserMedia`, then stop the camera

**Sources**
- MDN `MediaDevices.getUserMedia()`: https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia
- MDN `MediaStreamTrack.stop()`: https://developer.mozilla.org/en-US/docs/Web/API/MediaStreamTrack/stop

## What MDN says
- **Secure context only** (HTTPS or localhost). It "prompts the user for permission to use a media input which produces a `MediaStream`".
- Rejections: `NotAllowedError` (user or policy denied), `NotFoundError` (no camera), `NotReadableError` ("a hardware error occurred … which
  prevented access to the device", e.g. camera in use), `OverconstrainedError` (constraints impossible; has `.constraint`), `AbortError`,
  `SecurityError`.
- "It's possible for the returned promise to **neither resolve nor reject**, as the user is not required to make a choice at all and may ignore the
  request." → we need our own timeout.
- `track.stop()` "tells the user agent that the track's source … is no longer needed". Stopping every track turns the camera light off.

## Rules for this project
- Ask only after the user taps "Use camera". Constraints: `{ video: { facingMode: 'environment', width: { ideal: 1280 } }, audio: false }`.
- Wrap the call in a 20 s timeout → state "Waiting for camera permission…" then "Camera didn't respond".
- Map each error name to copy (Wren owns the wording): denied → how to re-enable; not found; in use; insecure origin.
- Capture: wait for `video.readyState >= HAVE_CURRENT_DATA` (or `requestVideoFrameCallback`), draw the frame, and **stop all tracks**
  (also on cancel, view change and `pagehide`).
- `Permissions-Policy: camera=(self)` is set by Harbor. A stricter `camera=()` would make getUserMedia reject.
- Verified by running: `examples/03-webcam-fake-device` (Chromium fake camera: frame captured, tracks ended, denial maps to NotAllowedError).
  Headless-shell Chromium rejects getUserMedia with `NotSupportedError`: map it too ("Choose a photo instead").

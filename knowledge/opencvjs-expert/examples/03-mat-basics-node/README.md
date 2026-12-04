# Example 03: cv.Mat basics, delete(), cvtColor and Lab scaling (Node.js)

Follows the official *Using OpenCV.js In Node.js* pattern: a global `Module` with `onRuntimeInitialized`, then `require('opencv.js')`.

**What good looks like:**
- Create Mats with the documented constructors. Read pixels through the typed-array property that matches the Mat type (`data`, `data32F`, `data32S`).
- `delete()` every Mat. `isDeleted()` is `true` afterwards and the heap returns to its baseline.
- Use `cvtColor(..., COLOR_RGB2Lab)` on 8-bit data and check OpenCV's documented scaling: pure red (255,0,0) is
  L≈53.24, a≈80.09, b≈67.20 → 8-bit `L*255/100 ≈ 136`, `a+128 ≈ 208`, `b+128 ≈ 195`.
- Building N×3 `CV_32F` samples without `reshape` (which 4.13.0 doesn't expose).

Run: `node verify.mjs`. It runs `mat-basics.cjs` in a child process and checks its JSON output.

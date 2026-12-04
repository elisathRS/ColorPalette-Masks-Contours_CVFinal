# Color spaces in OpenCV: RGB order, CIE Lab, 8-bit scaling

**Sources**
- OpenCV *Color conversions* (formulas), tag 4.13.0: https://github.com/opencv/opencv/blob/4.13.0/modules/imgproc/doc/colors.markdown
  (rendered: https://docs.opencv.org/4.13.0/de/d25/imgproc_color_conversions.html)
- OpenCV.js *Changing Colorspaces*: https://docs.opencv.org/4.13.0/db/d64/tutorial_js_colorspaces.html
- OpenCV.js *Using OpenCV.js* (`cv.imread` / `matFromImageData` give RGBA): https://docs.opencv.org/4.13.0/d0/d84/tutorial_js_usage.html

## What the docs say
- RGB ↔ CIE L\*a\*b\*: "In case of 8-bit and 16-bit images, R, G, and B are converted to the floating-point format and scaled to fit the 0 to 1 range."
- XYZ = M·RGB with M = `[[0.412453, 0.357580, 0.180423], [0.212671, 0.715160, 0.072169], [0.019334, 0.119193, 0.950227]]`,
  then X ← X/Xn with **Xn = 0.950456**, Z ← Z/Zn with **Zn = 1.088754** (a **D65** white).
- L ← 116·Y^(1/3) − 16 for Y > 0.008856, else 903.3·Y; a ← 500(f(X) − f(Y)) + delta; b ← 200(f(Y) − f(Z)) + delta.
- Output "0 ≤ L ≤ 100, −127 ≤ a ≤ 127, −127 ≤ b ≤ 127". **8-bit:** L ← L·255/100, a ← a + 128, b ← b + 128. **32-bit float:** left as is.
- Channel order: OpenCV.js images come from canvas `ImageData` → **RGBA**, so use `COLOR_RGBA2RGB` and `COLOR_RGB2Lab` (not the BGR codes of native
  OpenCV tutorials).

## Verified by running (example 02, real opencv.js 4.13.0)
- OpenCV **linearizes sRGB before the matrix** (the doc formula doesn't show it): gray 128 → L\* 53.58. Our `rgbToLabOpenCV` (sRGB transfer +
  the documented matrix and white) matches `cv.cvtColor` within ±1 in 8-bit and 0.15 in float.
- 8-bit Lab → RGB round trip: ±2 for ordinary colors but **(0,255,0) → (7,255,3)**. Float Lab (`CV_32FC3`) round trip is exact.
  → Convert k-means centers back to RGB **in float**.

## Rules
- Default `colorSpace = 'lab'`: k-means' Euclidean distance is much closer to perceived difference in Lab than in RGB.
- If you cluster 8-bit Lab (`CV_8UC3` → N×3 `CV_32F`), the centers are floats in the scaled encoding: `unlab8()` them (L·100/255, a−128,
  b−128), then convert with a 1×1 `CV_32FC3` Mat and `COLOR_Lab2RGB`, then ×255 and round.

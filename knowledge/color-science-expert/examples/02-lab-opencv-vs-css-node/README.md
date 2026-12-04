# Example 02: Lab done right: JS vs real `cv.cvtColor`, ΔE2000, and the D65/D50 trap (Node + Chromium)

What good looks like:
- `rgbToLabOpenCV` (`../color.mjs`) implements OpenCV's documented RGB→Lab (D65, Xn=0.950456, Zn=1.088754). It is checked against **real opencv.js
  4.13.0** `cv.cvtColor` for 10 colors: 8-bit within ±1, float within 0.2 ΔE (small implementation differences).
- Running it showed that **OpenCV linearizes sRGB before the matrix** (mid gray 128 → L\* 53.6), which `colors.markdown` doesn't spell out.
- **8-bit Lab is lossy:** an 8-bit Lab→RGB round trip in OpenCV is within ±2 for ordinary colors, but **pure green comes back as (7,255,3)**. The float
  path (`CV_32FC3`, RGB/255 in, Lab2RGB out) is exact. So convert k-means centers (already float) to RGB through a 1×1 `CV_32FC3` Mat, after
  `unlab8()` if you clustered 8-bit Lab.
- `deltaE2000` reproduces published CIEDE2000 test pairs (Sharma et al. 2005) to 4 decimals. Use ΔE2000 to merge near-duplicate swatches.
- **Trap:** CSS `lab()` uses a **D50** white (CSS Color 4), while OpenCV Lab is **D65**. Writing OpenCV Lab numbers into `lab()` renders the wrong
  color (several levels off in Chromium). Always send `hex`/`rgb` to CSS. Lab stays internal.

Run: `node verify.mjs` (needs opencv.js: `OPENCV_JS=/path/to/opencv.js`, otherwise SKIP). Sources: OpenCV `colors.markdown` (4.13.0), CSS Color 4
§9.1 and §20, MDN `lab()`.
